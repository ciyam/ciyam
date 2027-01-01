// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: View logic for the chat prototype. Parsing lives in "chat_parse.js" and all
// API access goes through the CIYAM class in "ciyam.js" - nothing here builds a URL.
//
// Everything rendered from a response is written with textContent. Message text,
// usernames and room names are supplied by other users and must never reach innerHTML.

const c_lobby_room = "0000000";
const c_reserved_room_no = "0000001";

// NOTE: Every 3 seconds (2026-12-17 - at 4 it "feels" rather slow). One still going when the next is due is let finish ("poll( )").
const c_poll_interval = 3000;

const c_max_sender_colours = 6;

// NOTE: The account selector has one fixed entry, "Enter an account PIN...", ahead of the saved
// PINs. There is no "Register" entry - accounts are added by admin and set up on the accounts
// page. There is deliberately no "admin" entry either. On a bootstrapped server the literal
// access "admin" is refused - "This web session is not valid (or has expired)" - because the
// access token is the PIN the bootstrap issued, which ".web_access_admin" merely points at.
// Admin signs in with that PIN like any other account.
const c_storage_device = "cws.device";
const c_storage_access = "cws.access";
const c_storage_hashed_prefix = "cws.hashed_";

var g_room = "";
var g_rooms = [ ];

// NOTE: Invitations waiting to be taken up, worked out from the Admin room's messages. The
// room total last seen for the Admin room says when to read it again; -1 means never read.
var g_invite_messages = [ ];
var g_invitations = [ ];

var g_announcements = [ ];
var g_announcements_drawn = "";

// NOTE: The room's pinned messages, from its last read - every read returns them all (the server, 2026-10-14).
var g_pinned = [ ];
var g_pinned_drawn = "";
var g_pinned_expanded = true;

// NOTE: A pin or unpin on its way - a second click meanwhile would undo it (found by review).
var g_pin_in_flight = false;
var g_invite_total = -1;
var g_selected_invite = "";
var g_members = [ ];
var g_room_name = "";
var g_room_owner = "";

var g_start_point = "";

// NOTE: The rooms looked at since the poll last read them (2026-12-29) - any read uses up what the node has waiting for the session, which is only
// filled again when asked from another place than the last. So a look for a call took a new message, and the poll was given nothing until the
// whole read, up to half a minute later. The poll after a look asks from the last message itself, which it has already ("peek_start_point( )") -
// until one is answered, as one the node was too busy for brings nothing. Each is how many looks there have been.
var g_rooms_peeked = { };
var g_poll_timer = null;
var g_last_poll = 0;

var g_edit_unique = "";
var g_edit_private = false;
var g_edit_draft = "";

// NOTE: The message being edited as it would be sent, unchanged - so saving it unchanged sends nothing (2026-10-31).
var g_edit_original = "";

// NOTE: What the message being edited is a reply to, or "" (2026-12-31) - kept as it is saved, and not in the box.
var g_edit_reply = "";

// NOTE: The message being replied to (2026-12-31), or null - { unique, before }, "before" who the box was for if the reply made it private.
var g_reply = null;

var g_recipients = [ ];

// NOTE: Direct messages started here and waiting for the others to accept - room number to
// { waiting, texts, total, checked }. A member sees nothing posted before they joined, so what is
// sent meanwhile is held. In memory only, like everything else the chat shows - but rebuilt after a
// reload from the reserved room ("restore_dm_outcomes( )"), "checked" false until the room's own
// member line has said who is still to join.
var g_dm_pending = { };

// NOTE: Conversations this user started that someone declined - room number to their names - and
// those everyone it was for declined, so nobody else will read them. From the reserved room each
// time, so they need no keeping.
var g_dm_declined = { };
var g_dm_shut = { };

// NOTE: Rooms whose offer of keys or a contact code was put off with "Not now" ("do_keys_offer_later( )") - until the next sign in.
var g_keys_offer_later = { };

// NOTE: Conversations whose waiting has been worked out this session - started here, or restored
// once. A restored one is not restored again after its people have joined.
var g_dm_checked = { };

// NOTE: The room this page was asked to open first - "#room=<number>", from "Open a linked tab" in
// another. Used once, then cleared from the address too.
var g_asked_room = "";

var g_dialog_mode = "create";

// NOTE: The dialog's people picker ("picker.js") - made the first time it is wanted.
var g_invite_picker = null;

// NOTE: Room Details' day and time picker for the close ("when_picker.js") - made the first time it is wanted too.
var g_close_when = null;

var g_known_users = [ ];

const c_first_load_limit = 15000;

var g_first_load = false;
var g_first_load_timer = null;

var g_console_open = false;
var g_console_loaded = false;

// NOTE: The request log the developer console shows. Kept here, in memory only, so that a
// console opened later can still see how this session began - sign in and the first loads
// happen before anyone opens the drawer. Request URLs carry credentials; the entries do
// not, because "make_log_entry( )" drops them.
const c_log_channel_name = "ciyam_console_log";

var g_request_log = [ ];
var g_request_log_id = 0;

// NOTE: Counts sessions ended in this page. Starting a count at sign out, not sign in,
// means the sign in requests belong to the session they start.
var g_session_seq = 0;

var g_in_poll = false;
var g_request_quiet = false;

// NOTE: When the node was last told this user is typing in the open room ("note_typing( )") - 0 once taken back, or another opened.
var g_typing_sent_at = 0;

// NOTE: The open room's members as its last read said, for who is typing ("show_typing( )") - kept apart from "g_members", as only
// the chat's own reads ("load_messages( )") mark it.
var g_typing_members = [ ];

var g_log_channel = null;

// ====================================================================
// Entry point
// ====================================================================

function chat( )
{
   // NOTE: The chat's tab, which the accounts page reuses rather than opening another - see
   // "open_app_tab( )" in "chat_parse.js".
   // NOTE: A call's own tab keeps the name it was opened with (2026-12-24, "call_tab.js").
   if( !call_tab_is_own( ) )
      window.name = c_tab_chat;

   g_asked_room = room_from_hash( window.location.hash );

   call_answer_take( );

   call_tab_open_for( );

   call_tab_layout( );

   window.addEventListener( "storage", function( event )
   {
      if( event.key === c_answer_key )
         call_answer_take( true );
   } );

   install_request_log( );

   watch_timeouts( );

   // NOTE: Read as the sign in reads its own - a browser that keeps nothing for the node (cookies blocked) refuses the use itself,
   // which stopped the page before its sign in was drawn (found 2026-12-10).
   if( signin_storage_get( c_storage_device ) !== null )
      ciyam.device = signin_storage_get( c_storage_device );

   // NOTE: The node's sign in, shared by every part ("signin.js", 2026-10-08) and the same in each (2026-10-10) - the
   // chat's own ids kept, so its suites carry on. It signs in at once, as it always did, with "Contacting the server..."
   // meanwhile.
   signin_build( document.getElementById( "signin_host" ), {
      note: "chat",
      ids: { access: "signin_access", submit: "signin_connect" },
      setup_href: "account.html#welcome",
      on_signed_in: enter_chat,
      on_busy: function( busy ) { if( busy ) begin_busy( ); else end_busy( ); }
   } );

   // NOTE: Switched to from another app in this tab, or reloaded - the session kept for the tab, if the node still
   // knows it (2026-10-09). Opened with "?source=", "chat.html" asks that page for its session instead.
   if( new URL( window.location.href ).searchParams.get( "source" ) === null )
   {
      signin_resume( ).then( function( resumed )
      {
         if( resumed )
            enter_chat( );
         else
            signin_show( );
      } );
   }
   else
      signin_show( );

   // NOTE: The app rail - the same in every app (2026-12-04): the chat's own in its account menu (desktop notifications; when the
   // rooms were last checked, Refresh and a linked tab in Technical details), the console its drawer, and Chat chosen there on a
   // phone the rooms again.
   apps_rail_build( document.getElementById( "apps_rail" ), {
      current: "chat",
      console: do_toggle_console,
      on_current: function( ) { if( apps_is_phone( ) ) chat_show_rooms( ); },
      menu_items: [ { id: "menu_notify", label: "Desktop notifications", state_id: "menu_notify_state", role: "menuitemcheckbox",
       on_click: do_menu_notify } ],
      menu_opened: show_notify_switch,
      menu_tech: chat_menu_tech,
      self: function( ) { return String( g_self ); },
      sign_out: do_disconnect,
      signed_out: async function( )
      {
         // NOTE: The session has gone already - nothing is asked of the node (found by review).
         await do_disconnect( true );

         set_error( "signin_error", "You signed out in another tab." );
      },
      unsent: unsent_work,
      here: function( ) { return ( g_room !== "" ) ? c_room_hash_prefix + g_room : ""; },
      in_call: chat_in_call,
      over: call_over_open
   } );

   // NOTE: The other apps' pages tell of new messages from here on ("notify.js").
   window.addEventListener( "pagehide", function( ) { notify_chat_mark( false ); } );

   // NOTE: Closed or reloaded in a call - the browser asks first, as the call would end (2026-12-07). Another app asks in the page
   // ("in_call").
   window.addEventListener( "beforeunload", function( event )
   {
      if( chat_in_call( ) )
      {
         event.preventDefault( );
         event.returnValue = "";
      }
   } );

   window.setInterval( update_poll_label, 1000 );

   // NOTE: Typing, and a change of width that re-wraps the text, both resize the composer.
   document.getElementById( "composer_input" ).addEventListener( "input", on_composer_input );

   install_attachments( );

   install_call_controls( );

   bind_format_bar( );

   init_composer_codes( );

   window.addEventListener( "resize", resize_composer );

   list_keep_end( );

   call_box_install( );

   keyboard_follow( );

   watch_drawer_widths( );

   // NOTE: Widened past a phone's width on the rooms (2026-12-04) - the page again, a room opened as at a computer's width.
   window.matchMedia( c_apps_phone_query ).addEventListener( "change", function( event )
   {
      if( !event.matches && chat_is_list( ) )
      {
         chat_list_mode( false );

         render_rooms( true );
      }
   } );

   // NOTE: An announcement dismissed in another tab of this browser goes here too.
   window.addEventListener( "storage", function( event )
   {
      if( ( ciyam.access !== "" ) && ( event.key === dismissed_key( ) ) )
         refresh_announcements( );
   } );

   document.addEventListener( "keydown", voice_key );

   // NOTE: Escape cancels whichever dialog is open. Bound on the document because the
   // dialogs are not focus traps, so the key would otherwise be missed depending on
   // what happens to have focus.
   document.addEventListener( "keydown", function( event )
   {
      if( event.key !== "Escape" )
         return;

      if( !document.getElementById( "room_dialog" ).hidden )
      {
         do_close_room_dialog( );

         event.preventDefault( );
      }
      else if( !document.getElementById( "room_key_dialog" ).hidden )
      {
         do_close_room_key_dialog( );

         event.preventDefault( );
      }
      else if( !document.getElementById( "contact_dialog" ).hidden )
      {
         do_close_contact_dialog( );

         event.preventDefault( );
      }
      else if( !document.getElementById( "qr_dialog" ).hidden )
      {
         do_close_qr_dialog( );

         event.preventDefault( );
      }
      else if( !document.getElementById( "scan_dialog" ).hidden )
      {
         do_close_scan_dialog( );

         event.preventDefault( );
      }
      else if( !document.getElementById( "composer_more_menu" ).hidden )
      {
         do_toggle_composer_more( false );

         document.getElementById( "composer_more" ).focus( );

         event.preventDefault( );
      }
      else if( !document.getElementById( "room_menu" ).hidden )
      {
         do_toggle_room_menu( false );

         document.getElementById( "room_menu_button" ).focus( );

         event.preventDefault( );
      }
      else if( !document.getElementById( "room_new_menu" ).hidden )
      {
         do_toggle_new_menu( false );

         document.getElementById( "room_new" ).focus( );

         event.preventDefault( );
      }
      else if( !document.getElementById( "call_menu" ).hidden )
      {
         do_toggle_call_menu( false );

         var call_button = document.querySelector( ".chat-call-wrap > .chat-call-start:not([hidden])" );

         if( call_button !== null )
            call_button.focus( );

         event.preventDefault( );
      }
      // NOTE: Not while something is asked over it - Escape answers that alone ("dialog.js").
      else if( !document.getElementById( "poll_dialog" ).hidden
       && !( document.getElementById( "dialog_scrim" ) && !document.getElementById( "dialog_scrim" ).hidden ) )
      {
         do_close_poll_dialog( );

         event.preventDefault( );
      }
      else if( !document.getElementById( "react_menu" ).hidden )
      {
         close_react_menu( true );

         event.preventDefault( );
      }
      else if( !document.getElementById( "emoji_panel" ).hidden )
      {
         close_emoji_panel( true );

         event.preventDefault( );
      }
      else if( open_drawer( ) !== "" )
      {
         close_drawers( true );

         event.preventDefault( );
      }
   } );

   document.addEventListener( "click", function( event )
   {
      // NOTE: A click outside the emoji panel closes it - its own button toggles it instead.
      if( !document.getElementById( "emoji_panel" ).hidden
       && !event.target.closest( "#emoji_panel" ) && !event.target.closest( "#emoji_toggle" ) )
         close_emoji_panel( false );

      // NOTE: And the reactions - a message's "react" toggles them instead.
      if( !document.getElementById( "react_menu" ).hidden
       && !event.target.closest( "#react_menu" ) && !event.target.closest( ".chat-message-react" ) )
         close_react_menu( false );

      // NOTE: And the rooms' + New menu - its button toggles it instead.
      if( !document.getElementById( "room_new_menu" ).hidden && !event.target.closest( ".chat-new-wrap" ) )
         do_toggle_new_menu( false );

      // NOTE: And the call menu - its buttons toggle it instead.
      if( !document.getElementById( "call_menu" ).hidden && !event.target.closest( ".chat-call-wrap" ) )
         do_toggle_call_menu( false );

      // NOTE: And the menu by the room's name - its button toggles it instead.
      if( !document.getElementById( "room_menu" ).hidden && !event.target.closest( ".chat-room-menu-wrap" ) )
         do_toggle_room_menu( false );

      // NOTE: And the message box's "+" menu - its button toggles it instead.
      if( !document.getElementById( "composer_more_menu" ).hidden && !event.target.closest( "#composer_more_menu" )
       && !event.target.closest( "#composer_more" ) )
         do_toggle_composer_more( false );
   } );

   // NOTE: Back to the tab, the room read whole at once - what changed while away is shown ("read_room_now( )"). The keys read
   // again too while the room offers a way to them - set up, or a contact added, on My account in another tab.
   document.addEventListener( "visibilitychange", function( )
   {
      if( !document.hidden )
      {
         read_room_now( );

         if( ( g_room !== "" ) && ( g_chat_keys !== null ) && ( encryption_action( chat_encryption_note( ) ) !== null ) )
            chat_keys_read( );
      }
   } );

   // NOTE: Back to the window too - shown behind another, then clicked, the tab was never hidden (2026-12-18).
   window.addEventListener( "focus", function( )
   {
      tray_count_send( );

      read_room_now( );
   } );

   // NOTE: The reactions sit beside their message - scrolled away from it, they close.
   document.getElementById( "message_list" ).addEventListener( "scroll", function( )
   {
      if( !document.getElementById( "react_menu" ).hidden )
         close_react_menu( false );
   } );

   bind_emoji_search( );
   bind_emoji_suggest( );
}

// ====================================================================
// Session
// ====================================================================

function enter_chat( )
{
   signin_keep_session( );

   document.getElementById( "signin_view" ).hidden = true;
   document.getElementById( "chat_view" ).hidden = false;

   apps_refresh( );

   // NOTE: Admin has no conversations of its own to start (2026-10-05).
   document.getElementById( "dm_new" ).hidden = !dm_allowed( dm_me( ) );
   document.getElementById( "console_session" ).textContent = "inherits chat session " + ciyam.sessid;

   // NOTE: On a phone the chat opens on its rooms (2026-12-04), as every messaging app does - a room is opened from them.
   // Not a call's own tab in a narrow window - it has no rooms to show.
   chat_list_mode( apps_is_phone( ) && !call_tab_is_own( ) );

   begin_first_load( );

   load_rooms( );

   start_polling( );

   // NOTE: Your keys, for encrypted direct messages ("chat_keys.js", 2026-10-25).
   chat_keys_read( );

   call_tab_begin( );
}

// ====================================================================
// Account menu - the app rail's ("apps_user_menu( )" in "apps.js", 2026-12-04), with the chat's own in it
// ====================================================================

// NOTE: When the rooms were last checked, Refresh and a linked tab - in the menu's Technical details. The icon is inline so the
// page still makes no outside request.
function chat_menu_tech( facts, actions )
{
   var row = document.createElement( "div" );
   var term = document.createElement( "dt" );
   var value = document.createElement( "dd" );

   term.textContent = "Checked:";
   value.className = "chat-mono";
   value.id = "rail_poll";

   row.appendChild( term );
   row.appendChild( document.createTextNode( " " ) );
   row.appendChild( value );

   facts.appendChild( row );

   var refresh = document.createElement( "button" );

   refresh.type = "button";
   refresh.className = "chat-btn chat-btn--small chat-refresh";
   refresh.id = "rail_refresh";
   refresh.title = "Check for new rooms and messages now";
   refresh.addEventListener( "click", do_refresh );

   var ns = "http://www.w3.org/2000/svg";
   var icon = document.createElementNS( ns, "svg" );

   icon.setAttribute( "class", "chat-refresh-icon" );
   icon.setAttribute( "viewBox", "0 0 16 16" );
   icon.setAttribute( "width", "14" );
   icon.setAttribute( "height", "14" );
   icon.setAttribute( "aria-hidden", "true" );
   icon.setAttribute( "focusable", "false" );

   [ [ "M13.2 8A5.2 5.2 0 1 1 11.6 4.3", "none", "currentColor" ], [ "M13.6 1.9v3.6H10z", "currentColor", "" ] ].forEach( function( part )
   {
      var path = document.createElementNS( ns, "path" );

      path.setAttribute( "d", part[ 0 ] );
      path.setAttribute( "fill", part[ 1 ] );

      if( part[ 2 ] )
      {
         path.setAttribute( "stroke", part[ 2 ] );
         path.setAttribute( "stroke-width", "1.6" );
         path.setAttribute( "stroke-linecap", "round" );
      }

      icon.appendChild( path );
   } );

   refresh.appendChild( icon );
   refresh.appendChild( document.createTextNode( "Refresh" ) );

   // NOTE: A linked tab takes over this session and polls on it too, which is what ISS-020 is about - two senders on one session
   // get each other's responses. It is here for testing that, not for everyday use.
   var linked = document.createElement( "button" );

   linked.type = "button";
   linked.className = "chat-user-menu-link";
   linked.title = "Opens the chat in a new tab sharing this session - no second sign in";
   linked.textContent = "Open a linked tab →";
   linked.addEventListener( "click", do_menu_linked_tab );

   // NOTE: The console's drawer for anyone, as the chat's top bar had it - the app rail has it for admin only (2026-12-04), so a
   // member's is here, with the other things for diagnosing.
   var console_link = document.createElement( "button" );

   console_link.type = "button";
   console_link.className = "chat-user-menu-link";
   console_link.id = "menu_console";
   console_link.textContent = "Console";
   console_link.addEventListener( "click", function( )
   {
      apps_menu_close( false );

      do_toggle_console( );
   } );

   actions.appendChild( refresh );
   actions.appendChild( linked );
   actions.appendChild( console_link );
}

// ====================================================================
// Desktop notifications (2026-10-20) - while the chat is open but not in front (the other apps' pages: "notify.js"); who and where, never
// what was said ("notifications_due( )" and "messages_notification( )" in "chat_parse.js"). Offered once by a bar, then
// switched in the account menu or on My account ("notify.js").
// ====================================================================

// NOTE: What the room list showed last - null until the first look after signing in, which notifies of nothing.
var g_notify_seen = null;

// NOTE: Whether invitations have been read yet this sign in - they come after the first room list, and those waiting then
// are not news ("notifications_due( )").
var g_invitations_known = false;

function show_notify_switch( )
{
   var on = notify_is_on( );

   document.getElementById( "menu_notify" ).setAttribute( "aria-checked", on ? "true" : "false" );
   document.getElementById( "menu_notify_state" ).textContent = notify_menu_word( on, notify_state( ) );
   document.getElementById( "menu_notify" ).title = notify_status_text( on ? "on" : "off", notify_state( ) );
}

// NOTE: Whether a message has come while the chat was in the background, this time on the page - the rooms' line offers notifications
// only then ("notify_offer( )"); and the phone's offer answered, kept for the account on this browser.
var g_notify_missed = false;

const c_storage_phone_alerts_offered = "cws.phone_alerts_offered_";

function phone_alerts_answered( )
{
   try
   {
      return !!localStorage.getItem( c_storage_phone_alerts_offered + ciyam.username );
   }
   catch( e )
   {
      return false;
   }
}

function show_notify_bar( )
{
   var offer = notify_offer( notify_setting( ), notify_state( ), g_notify_missed, notify_is_mobile( ), phone_alerts_answered( ) );
   var bar = document.getElementById( "notify_bar" );

   bar.hidden = ( offer === "" );
   bar.dataset.offer = offer;

   document.getElementById( "notify_bar_text" ).textContent = ( offer === "phone" ) ? "Have calls ring your phone, even with the chat closed?"
    : "Get a notification when a message comes while you're away - who and where, never what was said.";
   document.getElementById( "notify_bar_yes" ).textContent = ( offer === "phone" ) ? "Set up" : "Turn on";
}

async function do_notify_bar( on )
{
   var bar = document.getElementById( "notify_bar" );

   bar.hidden = true;

   if( bar.dataset.offer === "phone" )
   {
      try
      {
         localStorage.setItem( c_storage_phone_alerts_offered + ciyam.username, on ? "set up" : "not now" );
      }
      catch( e )
      {
      }

      if( on )
         apps_go( "account", "#notify", null );

      return;
   }

   var outcome = await notify_switch( on );

   if( on && ( outcome !== "on" ) )
      show_alert( notify_status_text( "off", outcome ), "is-info" );
}

async function do_menu_notify( )
{
   var turning_on = !notify_is_on( );

   if( turning_on && ( notify_state( ) !== "ok" ) )
   {
      apps_menu_close( true );

      show_alert( notify_status_text( "off", notify_state( ) ), "is-info" );

      return;
   }

   var outcome = await notify_switch( turning_on );

   document.getElementById( "notify_bar" ).hidden = true;

   show_notify_switch( );

   if( turning_on && ( outcome !== "on" ) )
      show_alert( notify_status_text( "off", outcome ), "is-info" );
}

// NOTE: In front - this tab showing and the window in use - when nothing is sent; the person is already looking.
function chat_in_front( )
{
   return ( document.visibilityState === "visible" ) && document.hasFocus( );
}

// NOTE: A click brings the chat forward on the room, or on the invitation ("notify_send( )" in "notify.js") - out from under another app
// open over it, unless this person stays there for what isn't saved.
function send_notification( note, silent )
{
   notify_send( note, silent, async function( )
   {
      if( !await call_over_leave( note.invite ? "" : c_room_hash_prefix + note.room ) )
         return;

      if( note.invite )
         select_invitation( note.room );
      else if( note.room !== g_room )
         select_room( note.room, "" );
   } );
}

// NOTE: After each read of the room list - what has come since the last, sent if they are on and the chat is not in front.
// While the tab is hidden the open room is not read ("poll( )"), so it is news too - by its total ("notifications_due( )").
function notify_rooms( )
{
   notify_chat_mark( true );

   // NOTE: Only the rooms the person is shown - not the Admin room for anyone else, whose count moves with a pin (found testing).
   var due = notifications_due( g_notify_seen, visible_rooms( g_rooms, ciyam.is_admin ), g_invitations, g_room,
    ciyam.username, g_invitations_known, document.hidden || ( g_call_over !== null ), g_displays );

   g_notify_seen = due.seen;

   if( ( due.notes.length > 0 ) && !chat_in_front( ) )
      notify_missed( );

   if( notify_is_on( ) && !chat_in_front( ) && ( due.notes.length > 0 ) )
   {
      var silent = message_sound( );

      due.notes.forEach( function( note ) { send_notification( note, silent ); } );
   }
}

// NOTE: The sound chosen for new messages (2026-12-22, "chime_play( )" in "ring.js"), once however many - none over a call's ring.
// Whether their notifications are then to be silent. The call code may not be read in yet.
function message_sound( )
{
   if( typeof call_audio !== "function" )
      return false;

   var context = call_audio( );

   // NOTE: A ring not heard, as the page can't make sound yet, is no reason for the computer's own to be off.
   if( g_call_ring_sound !== null )
      return ( context !== null ) && ( context.state === "running" );

   return chime_play( context );
}

// NOTE: A message come while the chat was in the background - the rooms' line may offer notifications now.
function notify_missed( )
{
   if( g_notify_missed )
      return;

   g_notify_missed = true;

   show_notify_bar( );
}

// NOTE: What has been seen in the open room ("tray_seen_next( )") - what is after it counts as waiting in the desktop app's tray.
var g_tray_seen = { room: "", unique: "", read: false };

// NOTE: What waits, for the desktop app's tray (2026-12-26) - what the rail counts, and what has come in the open room while the chat is
// not in front: read as it comes, so the node counts none of it. "whole" as the room is read from its start.
function tray_count_send( whole )
{
   if( !apps_desktop_counts( ) )
      return;

   // NOTE: Nothing waits once signed out, nor as it begins - the session is there until the node has answered (found by review).
   if( g_signing_out || ( ciyam.sessid === "" ) )
   {
      g_tray_seen = { room: "", unique: "", read: false };

      apps_desktop_unread( 0 );

      return;
   }

   var rows = open_room_rows( );

   g_tray_seen = tray_seen_next( g_tray_seen, g_room, rows, chat_in_front( ) && !chat_unseen( ), whole === true );

   var here = g_tray_seen.read ? messages_since( rows, g_tray_seen.unique ) : 0;

   // NOTE: Out of sight ("chat_unseen( )") the room is looked at without being read - so once it is read anywhere, as in the app's own window
   // during a call in another, none of it waits (found by review).
   if( chat_unseen( ) )
      here = Math.min( here, ( find_room( g_room ) || { } ).unread || 0 );

   apps_desktop_unread( unread_elsewhere( g_rooms, g_invitations, g_room, ciyam.is_admin ) + here );
}

// NOTE: The open room's new messages - read by the chat as they come, so the room list never counts them as unread.
function notify_messages( messages )
{
   if( chat_in_front( ) )
      return;

   var note = messages_notification( messages, ciyam.username, g_room, g_room_name, g_start_point, g_displays );

   if( note === null )
      return;

   notify_missed( );

   if( notify_is_on( ) )
      send_notification( note, message_sound( ) );
}

function do_menu_linked_tab( )
{
   apps_menu_close( false );

   do_open_linked_tab( );
}

// NOTE: Whether leaving this page would end a call ("call_holds_page( )") - the call code may not be read in yet.
function chat_in_call( )
{
   var one = ( typeof g_call !== "undefined" ) && ( g_call !== null ) ? g_call.state : "";

   return call_holds_page( one, ( typeof g_group_call !== "undefined" ) && ( g_group_call !== null ) );
}

// NOTE: What leaving for another app in this tab would lose - the switcher asks first (2026-10-09).
function unsent_work( )
{
   if( ciyam.sessid === "" )
      return "";

   if( ( document.getElementById( "composer_input" ).value.trim( ) !== "" ) || ( g_attachment !== null ) )
      return "Your message isn't sent yet.";

   if( voice_is_kept( ) )
      return "Your voice message isn't sent yet.";

   var held = Object.keys( g_dm_pending ).some( function( room ) { return g_dm_pending[ room ].texts.length > 0; } );

   return held ? "A message waiting for them to accept would be lost." : "";
}

// ====================================================================
// Emoji panel
// ====================================================================

// NOTE: The curated list is in "chat_emoji.js", read in the first time either the panel or the
// ":name" suggestions want it. The panel's buttons are built the first time it opens.
var g_emoji_catalogue = null;
var g_emoji_panel_built = false;

// NOTE: Per account, like the other saved settings. The first version kept one list for the
// whole browser under "cws.emoji_recent"; that is simply dropped.
const c_storage_emoji_recent_old = "cws.emoji_recent";

const c_emoji_suggest_max = 8;

var g_emoji_suggestions = [ ];
var g_emoji_suggest_index = 0;
var g_emoji_suggest_query = null;

function emoji_list( )
{
   if( g_emoji_catalogue === null )
      g_emoji_catalogue = emoji_catalogue( );

   return g_emoji_catalogue;
}

// NOTE: By the account's name, not its PIN - "account_storage_key( )" in "chat_parse.js".
function emoji_recent_key( )
{
   return account_storage_key( c_storage_emoji_recent_by_name, ciyam.username, ciyam.is_admin );
}

// NOTE: A phone has emoji on its own keyboard, and focusing a field there brings the keyboard
// up over the panel - so on a touch screen nothing is focused for the user.
function has_fine_pointer( )
{
   return window.matchMedia( "(pointer: fine)" ).matches;
}

function do_toggle_emoji( )
{
   if( document.getElementById( "emoji_panel" ).hidden )
      open_emoji_panel( );
   else
      close_emoji_panel( true );
}

function open_emoji_panel( )
{
   if( document.getElementById( "emoji_toggle" ).disabled )
      return;

   if( !g_emoji_panel_built )
   {
      emoji_list( );

      build_emoji_panel( );

      g_emoji_panel_built = true;
   }

   close_emoji_suggest( );

   var search = document.getElementById( "emoji_search" );

   search.value = "";

   render_recent_emoji( );
   show_emoji_results( "" );

   document.getElementById( "emoji_scroll" ).scrollTop = 0;
   document.getElementById( "emoji_panel" ).hidden = false;
   document.getElementById( "emoji_toggle" ).setAttribute( "aria-expanded", "true" );

   if( has_fine_pointer( ) )
      search.focus( );
}

function close_emoji_panel( restore_focus )
{
   var panel = document.getElementById( "emoji_panel" );

   if( panel.hidden )
      return;

   panel.hidden = true;

   document.getElementById( "emoji_toggle" ).setAttribute( "aria-expanded", "false" );

   if( restore_focus && has_fine_pointer( ) )
      document.getElementById( "composer_input" ).focus( );
}

function emoji_button( item )
{
   var button = document.createElement( "button" );

   button.type = "button";
   button.className = "chat-emoji";
   button.textContent = item.char;
   button.title = item.name;
   button.setAttribute( "aria-label", item.name );

   button.addEventListener( "click", function( ) { insert_emoji( item.char ); } );

   return button;
}

function emoji_section( id, label, items )
{
   var section = document.createElement( "section" );

   section.className = "chat-emoji-section";
   section.dataset.section = id;

   var head = document.createElement( "h3" );

   head.className = "chat-emoji-section-head";
   head.textContent = label;

   var grid = document.createElement( "div" );

   grid.className = "chat-emoji-grid";

   items.forEach( function( item ) { grid.appendChild( emoji_button( item ) ); } );

   section.appendChild( head );
   section.appendChild( grid );

   return section;
}

// NOTE: One section per category, then two that change - Recent at the top, and the search
// results, shown in place of everything else while there is something typed.
function build_emoji_panel( )
{
   var scroll = document.getElementById( "emoji_scroll" );
   var tabs = document.getElementById( "emoji_tabs" );

   scroll.appendChild( emoji_section( "recent", "Recent", [ ] ) );
   scroll.appendChild( emoji_section( "results", "Results", [ ] ) );

   g_emoji_catalogue.forEach( function( category )
   {
      scroll.appendChild( emoji_section( category.id, category.label, category.items ) );

      var tab = document.createElement( "button" );

      tab.type = "button";
      tab.className = "chat-emoji-tab";
      tab.textContent = category.icon;
      tab.title = category.label;
      tab.setAttribute( "aria-label", category.label );

      tab.addEventListener( "click", function( )
      {
         var search = document.getElementById( "emoji_search" );

         if( search.value !== "" )
         {
            search.value = "";

            show_emoji_results( "" );
         }

         var target = scroll.querySelector( "[data-section=\"" + category.id + "\"]" );

         scroll.scrollTop = target.offsetTop - scroll.offsetTop;
      } );

      tabs.appendChild( tab );
   } );
}

function read_recent_emoji( )
{
   try
   {
      localStorage.removeItem( c_storage_emoji_recent_old );

      return parse_recent_emoji( localStorage.getItem( emoji_recent_key( ) ) );
   }
   catch( e )
   {
      return [ ];
   }
}

function remember_recent_emoji( char )
{
   try
   {
      localStorage.setItem( emoji_recent_key( ), JSON.stringify( push_recent_emoji( read_recent_emoji( ), char ) ) );
   }
   catch( e )
   {
   }
}

// NOTE: Recent is drawn when the panel opens, not as emoji are picked - the row moving under
// the pointer while several are clicked in turn would put the wrong one in.
function render_recent_emoji( )
{
   var section = document.querySelector( "#emoji_scroll [data-section=\"recent\"]" );

   var grid = section.querySelector( ".chat-emoji-grid" );

   grid.textContent = "";

   var names = { };

   g_emoji_catalogue.forEach( function( category )
   {
      category.items.forEach( function( item ) { names[ item.char ] = item.name; } );
   } );

   var recent = read_recent_emoji( ).filter( function( char ) { return names[ char ] !== undefined; } );

   recent.forEach( function( char ) { grid.appendChild( emoji_button( { char: char, name: names[ char ] } ) ); } );

   section.hidden = ( recent.length === 0 );
}

function show_emoji_results( query )
{
   var scroll = document.getElementById( "emoji_scroll" );

   var searching = ( query.trim( ) !== "" );

   scroll.querySelectorAll( ".chat-emoji-section" ).forEach( function( section )
   {
      var id = section.dataset.section;

      if( id === "results" )
         section.hidden = !searching;
      else if( id === "recent" )
         section.hidden = searching || ( section.querySelector( ".chat-emoji-grid" ).children.length === 0 );
      else
         section.hidden = searching;
   } );

   if( !searching )
      return;

   var results = scroll.querySelector( "[data-section=\"results\"]" );

   var grid = results.querySelector( ".chat-emoji-grid" );

   grid.textContent = "";

   var found = search_emoji( g_emoji_catalogue, query );

   found.forEach( function( item ) { grid.appendChild( emoji_button( item ) ); } );

   results.querySelector( ".chat-emoji-section-head" ).textContent = ( found.length === 0 ) ? "No emoji match" : "Results";

   scroll.scrollTop = 0;
}

function bind_emoji_search( )
{
   var search = document.getElementById( "emoji_search" );

   search.addEventListener( "input", function( ) { show_emoji_results( search.value ); } );

   // NOTE: Enter takes the first result, as a search box usually does.
   search.addEventListener( "keydown", function( event )
   {
      if( event.key !== "Enter" )
         return;

      event.preventDefault( );

      var first = document.querySelector( "#emoji_scroll [data-section=\"results\"] .chat-emoji" );

      if( first !== null )
         insert_emoji( first.textContent );
   } );
}

// NOTE: Goes in where the cursor was in the message box - its selection is kept while the
// panel has the focus - and the cursor moves past it, so several in a row land in order.
function insert_emoji( char )
{
   var input = document.getElementById( "composer_input" );

   if( input.disabled )
      return;

   var start = input.selectionStart;
   var end = input.selectionEnd;

   input.value = input.value.substring( 0, start ) + char + input.value.substring( end );

   var after = start + char.length;

   input.setSelectionRange( after, after );

   // NOTE: The same path as typing, so the box grows and the byte count follows.
   input.dispatchEvent( new Event( "input" ) );

   remember_recent_emoji( char );
}

// ====================================================================
// ":name" suggestions - the emoji autocomplete
// ====================================================================

// NOTE: Typing ":" and two letters - ":thu" - offers the emoji whose names match, above the
// message box. Up and Down move through them, Tab or Enter takes one in place of the ":thu",
// Escape puts them away. "emoji_query_at( )" decides when, so "10:30" and ":)" never do.
function update_emoji_suggest( )
{
   var input = document.getElementById( "composer_input" );

   var found = null;

   if( !input.disabled && ( input.selectionStart === input.selectionEnd ) )
      found = emoji_query_at( input.value, input.selectionStart );

   var list = found ? suggest_emoji( emoji_list( ), found.query, c_emoji_suggest_max ) : [ ];

   if( list.length === 0 )
   {
      close_emoji_suggest( );

      return;
   }

   if( ( g_emoji_suggest_query === null ) || ( g_emoji_suggest_query.query !== found.query ) )
      g_emoji_suggest_index = 0;

   g_emoji_suggest_query = found;
   g_emoji_suggestions = list;

   close_emoji_panel( false );

   render_emoji_suggest( );
}

function emoji_suggest_open( )
{
   return !document.getElementById( "emoji_suggest" ).hidden;
}

function render_emoji_suggest( )
{
   var host = document.getElementById( "emoji_suggest" );
   var input = document.getElementById( "composer_input" );

   host.textContent = "";

   g_emoji_suggestions.forEach( function( item, index )
   {
      var option = document.createElement( "li" );

      option.id = "emoji_suggest_" + index;
      option.className = "chat-emoji-option";
      option.setAttribute( "role", "option" );
      option.setAttribute( "aria-selected", ( index === g_emoji_suggest_index ) ? "true" : "false" );

      var char = document.createElement( "span" );

      char.className = "chat-emoji-option-char";
      char.textContent = item.char;

      var code = document.createElement( "span" );

      code.className = "chat-emoji-option-code";
      code.textContent = emoji_shortcode( item.name );

      option.appendChild( char );
      option.appendChild( code );

      // NOTE: On mousedown, so the message box keeps the focus and its cursor.
      option.addEventListener( "mousedown", function( event )
      {
         event.preventDefault( );

         take_emoji_suggestion( index );
      } );

      host.appendChild( option );
   } );

   host.hidden = false;

   input.setAttribute( "aria-expanded", "true" );
   input.setAttribute( "aria-activedescendant", "emoji_suggest_" + g_emoji_suggest_index );

   var current = document.getElementById( "emoji_suggest_" + g_emoji_suggest_index );

   if( current !== null )
      current.scrollIntoView( { block: "nearest" } );
}

function close_emoji_suggest( )
{
   var host = document.getElementById( "emoji_suggest" );

   if( host.hidden )
      return;

   host.hidden = true;
   host.textContent = "";

   g_emoji_suggestions = [ ];
   g_emoji_suggest_query = null;

   var input = document.getElementById( "composer_input" );

   input.setAttribute( "aria-expanded", "false" );
   input.removeAttribute( "aria-activedescendant" );
}

function take_emoji_suggestion( index )
{
   var item = g_emoji_suggestions[ index ];
   var query = g_emoji_suggest_query;

   if( !item || !query )
      return;

   var input = document.getElementById( "composer_input" );

   var caret = input.selectionStart;

   input.value = input.value.substring( 0, query.start ) + item.char + input.value.substring( caret );

   var after = query.start + item.char.length;

   input.setSelectionRange( after, after );

   close_emoji_suggest( );

   input.dispatchEvent( new Event( "input" ) );

   remember_recent_emoji( item.char );
}

// NOTE: The keys the suggestions take while they are showing - returns true when it took one.
// Escape is kept from the page's own handler, which would otherwise close a panel as well.
function emoji_suggest_key( event )
{
   if( !emoji_suggest_open( ) )
      return false;

   var count = g_emoji_suggestions.length;

   if( ( event.key === "ArrowDown" ) || ( event.key === "ArrowUp" ) )
   {
      g_emoji_suggest_index = ( g_emoji_suggest_index + ( ( event.key === "ArrowDown" ) ? 1 : count - 1 ) ) % count;

      render_emoji_suggest( );
   }
   else if( ( ( event.key === "Enter" ) && !event.shiftKey ) || ( event.key === "Tab" ) )
      take_emoji_suggestion( g_emoji_suggest_index );
   else if( event.key === "Escape" )
   {
      close_emoji_suggest( );

      event.stopPropagation( );
   }
   else
      return false;

   event.preventDefault( );

   return true;
}

function bind_emoji_suggest( )
{
   var input = document.getElementById( "composer_input" );

   // NOTE: Moving the cursor can move into or out of a ":name".
   input.addEventListener( "click", update_emoji_suggest );

   input.addEventListener( "keyup", function( event )
   {
      if( [ "ArrowLeft", "ArrowRight", "Home", "End" ].indexOf( event.key ) >= 0 )
         update_emoji_suggest( );
   } );

   input.addEventListener( "blur", close_emoji_suggest );
}

// ====================================================================
// Narrow screens - the room rail and room details slide over the thread
// ====================================================================

// NOTE: These match the widths in "chat.css" at which each panel leaves the page. One panel
// is open at a time. Room details stay until closed; the rail also closes on picking a room.
// Room details start closed on a wide window too (2026-12-30), to leave more room for the messages.
const c_rail_width_query = "(max-width: 820px)";
const c_details_width_query = "(max-width: 1100px)";

function open_drawer( )
{
   var app = document.getElementById( "chat_view" );

   if( app.classList.contains( "is-rail-open" ) )
      return "rail";

   if( app.classList.contains( "is-details-open" ) )
      return "details";

   return "";
}

function set_drawer( which, restore_focus )
{
   var was = open_drawer( );

   var app = document.getElementById( "chat_view" );

   app.classList.toggle( "is-rail-open", ( which === "rail" ) );
   app.classList.toggle( "is-details-open", ( which === "details" ) );

   update_drawer_toggles( );

   // NOTE: Focus goes into a panel as it opens - it comes before or after the thread, so the
   // keyboard would otherwise have to go the long way round to reach it.
   if( which === "rail" )
   {
      var rail = document.getElementById( "room_rail" );

      var target = rail.querySelector( ".chat-room.is-selected" ) || rail.querySelector( "button" );

      if( target )
         target.focus( { preventScroll: true } );
   }
   else if( which === "details" )
      document.querySelector( "#room_details .chat-drawer-close" ).focus( { preventScroll: true } );
   else if( restore_focus && ( was !== "" ) )
      document.getElementById( ( was === "rail" ) ? "rail_toggle" : "details_toggle" ).focus( );
}

function close_drawers( restore_focus )
{
   if( open_drawer( ) !== "" )
      set_drawer( "", restore_focus );
}

function do_toggle_rail( )
{
   // NOTE: On a phone the rooms are a page of their own (2026-12-04) - "<" goes back to them.
   if( apps_is_phone( ) )
   {
      chat_show_rooms( );

      return;
   }

   set_drawer( ( open_drawer( ) === "rail" ) ? "" : "rail", true );
}

// NOTE: On a phone (2026-12-04, the one shell): the rooms a page with the apps' bar under it, and a room a page of its own with
// "<" back - as every messaging app has it. "is-list" while the rooms are shown.
function chat_is_list( )
{
   return document.getElementById( "chat_view" ).classList.contains( "is-list" );
}

function chat_list_mode( on )
{
   document.getElementById( "chat_view" ).classList.toggle( "is-list", !!on );

   // NOTE: The announcements above the rooms while they are the page, the room's messages out of sight - and back over the
   // messages with a room open (2026-12-04: on a phone nobody saw one until a room was opened).
   var strip = document.getElementById( "announcements" );
   var before = on ? document.querySelector( "#room_rail > .chat-rail-head" ) : document.getElementById( "pinned" );

   if( strip.nextElementSibling !== before )
      before.parentNode.insertBefore( strip, before );

   // NOTE: A call ringing told on the card while its panel, the room's, is out of sight - and the panel again once it isn't.
   call_ring_card( );
}

// NOTE: Back to the rooms - the room is left, not kept open behind them: reading the open room marks it read, so the polls would
// mark it seen while nobody was looking.
function chat_show_rooms( )
{
   if( chat_is_list( ) )
      return;

   if( g_edit_unique !== "" )
      do_abandon_edit( );

   close_react_menu( false );
   close_emoji_panel( false );
   close_emoji_suggest( );
   close_drawers( false );

   voice_leave_room( "" );

   g_room = "";
   g_start_point = "";
   g_selected_invite = "";
   g_members = [ ];
   g_recipients = [ ];
   g_reply = null;

   clear_pinned( );
   hide_undo_delete( );

   chat_list_mode( true );

   show_thread_view( );
   render_rooms( true );
   update_drawer_toggles( );

   var first = document.querySelector( "#room_rail .chat-room" );

   if( first )
      first.focus( { preventScroll: true } );
}

function do_toggle_details( )
{
   set_drawer( ( open_drawer( ) === "details" ) ? "" : "details", true );
}

// NOTE: The rail open when the window widens past its width is part of the page again, and would come back as a drawer if the window
// narrowed later - so it is closed. Room details, beside the thread on a wide window, are closed either way - narrowed, they would cover it.
function watch_drawer_widths( )
{
   [ [ c_rail_width_query, "rail" ], [ c_details_width_query, "details" ] ].forEach( function( pair )
   {
      window.matchMedia( pair[ 0 ] ).addEventListener( "change", function( event )
      {
         if( ( !event.matches || ( pair[ 1 ] === "details" ) ) && ( open_drawer( ) === pair[ 1 ] ) )
            close_drawers( false );
      } );
   } );
}

// NOTE: The rail's button carries a count of what is waiting elsewhere, since the rail and its
// counts are out of sight - and so does the tab's title, for a tab in the background (2026-10-12).
const c_chat_title = "CIYAM Chat";

function update_drawer_toggles( )
{
   var drawer = open_drawer( );

   var count = unread_elsewhere( g_rooms, g_invitations, g_room, ciyam.is_admin );

   var waiting = badge_text( count );

   if( call_tab_is_own( ) )
      call_tab_title_show( );
   else if( g_call_over === null )
      document.title = page_title( c_chat_title, count );

   // NOTE: And on the app rail's Chat, and the phone's bar (2026-12-04).
   document.querySelectorAll( "[data-badge='chat']" ).forEach( function( item )
   {
      item.textContent = waiting;
      item.hidden = ( waiting === "" );
   } );

   var badge = document.getElementById( "rail_badge" );

   set_text( badge, waiting );

   badge.hidden = ( waiting === "" );

   tray_count_send( );

   var rail = document.getElementById( "rail_toggle" );

   rail.setAttribute( "aria-expanded", ( drawer === "rail" ) ? "true" : "false" );
   rail.setAttribute( "aria-label", ( ( drawer === "rail" ) ? "Hide rooms" : "Show rooms" )
    + ( ( waiting !== "" ) ? " (" + waiting + " unread)" : "" ) );

   var details = document.getElementById( "details_toggle" );

   details.setAttribute( "aria-expanded", ( drawer === "details" ) ? "true" : "false" );
   var what = room_is_dm( ) ? "chat details" : "room details";

   details.setAttribute( "aria-label", ( ( drawer === "details" ) ? "Hide " : "Show " ) + what );
}

// NOTE: Between sign in and the first room's messages the thread showed "No room selected"
// - untrue, just not loaded yet - or, after signing out and back in, the previous room's
// header. A spinner holds the thread until the first room is ready or there is none.
function begin_first_load( )
{
   g_first_load = true;

   if( g_first_load_timer !== null )
      window.clearTimeout( g_first_load_timer );

   // NOTE: A lost response must not leave the spinner up for good.
   g_first_load_timer = window.setTimeout( end_first_load, c_first_load_limit );

   show_thread_view( );
}

function end_first_load( )
{
   if( g_first_load_timer !== null )
   {
      window.clearTimeout( g_first_load_timer );

      g_first_load_timer = null;
   }

   if( !g_first_load )
      return;

   g_first_load = false;

   show_thread_view( );

   var list = document.getElementById( "message_list" );

   // NOTE: Messages rendered while the list was hidden could not scroll it.
   list.scrollTop = list.scrollHeight;
}

// NOTE: The one place that decides which of the thread's views is showing.
function show_thread_view( )
{
   var loading = g_first_load && !g_chat_off;
   var has_room = ( g_room !== "" ) && !g_chat_off;
   var inviting = !loading && !has_room && !g_chat_off && ( g_selected_invite !== "" );

   document.getElementById( "thread_off" ).hidden = !g_chat_off;

   document.getElementById( "thread_loading" ).hidden = !loading;
   document.getElementById( "thread_invite" ).hidden = !inviting;
   document.getElementById( "thread_empty" ).hidden = loading || has_room || inviting || g_chat_off;
   // NOTE: Only a room has its head at every width; for an invitation or an empty thread it
   // holds the narrow screen's panel buttons, so the title says where the user is.
   var head = document.getElementById( "thread_head" );

   head.hidden = loading;
   head.dataset.view = has_room ? "room" : ( inviting ? "invite" : "empty" );

   if( !has_room )
      document.getElementById( "thread_name" ).textContent = inviting ? "Invitation" : "Rooms";

   document.getElementById( "message_list" ).hidden = loading || !has_room;
   document.getElementById( "composer" ).hidden = loading || !has_room;
   document.getElementById( "room_panel" ).hidden = loading || ( !has_room && !inviting );
   // NOTE: Announcements show whatever the thread holds - someone with no rooms yet is the
   // very person a welcome is for.
   document.getElementById( "announcements" ).hidden = loading || ( g_announcements.length === 0 );

   document.getElementById( "pinned" ).hidden = loading || !has_room || ( g_pinned.length === 0 );

   // NOTE: Another room open, or none - a call going on is in its room, or a box over the page.
   call_box_show( );
}

const c_sign_out_wait_ms = 6000;

// NOTE: Signing out - the keys already forgotten, so nothing is sent meanwhile: it would go unsealed in a room that is encrypted,
// and alongside the sign out (found by review, 2026-11-02).
var g_signing_out = false;

// NOTE: "already_ended" - another tab signed out of every app - clears this page without a request: the session has
// gone, and a request made now would be outside the queue (ISS-005, found by review).
async function do_disconnect( already_ended )
{
   g_signing_out = true;

   stop_polling( );

   // NOTE: A call ends with the session - its camera and microphone let go ("chat_call.js").
   call_sign_out( );
   group_call_sign_out( );

   // NOTE: As does a recording's ("chat_voice.js").
   voice_forget( );

   chat_keys_forget( );

   g_rooms_peeked = { };

   signin_forget_session( );

   if( already_ended === true )
   {
      ciyam.sessid = "";
      ciyam.unique = "";
   }
   else
   {
      // NOTE: After what is already queued, so it cannot cross a request still waiting for its answer and the two swap answers
      // (ISS-005) - but not waiting long behind one: after a few seconds it goes anyway (found by review, 2026-11-01).
      // NOTE: A poll part way through let reach its next step, where it stops, and what was queued answered - waited on again
      // while it grows, as a request's answer may queue another (invitations, a held room), which went alongside the sign out
      // (found by review, 2026-11-13).
      var wait_until = Date.now( ) + c_sign_out_wait_ms;

      var settled = ( async function( )
      {
         await g_poll_running;

         var chain = null;

         while( ( chain !== g_request_chain ) && ( Date.now( ) < wait_until ) )
         {
            chain = g_request_chain;

            await chain;
         }
      } )( );

      await Promise.race( [ settled, new Promise( function( done ) { window.setTimeout( done, c_sign_out_wait_ms ); } ) ] );

      await ciyam.disconnect( function( ) { } );
   }

   // NOTE: Signed out, a linked chat is linked no more - see "forget_source( )".
   forget_source( );

   g_room = "";
   g_rooms = [ ];
   g_members = [ ];
   g_start_point = "";
   g_typing_sent_at = 0;
   g_typing_members = [ ];
   g_expiry_asked = null;
   g_expired_due = 0;
   g_expired_shown = [ ];

   forget_attachments( );

   do_toggle_room_menu( false );

   // NOTE: Nor who was typing - the line left in the list for the next account to see (found by review).
   show_typing( );

   // NOTE: The badge and the bar's line go with the room (found by review, 2026-11-02).
   show_encryption( );

   clear_pinned( );

   hide_undo_delete( );

   // NOTE: The room's messages go too - hidden was not enough, as those opened with this account's keys stayed in the page,
   // readable there until the next room was opened (found by review, 2026-11-01).
   document.getElementById( "message_list" ).replaceChildren( );

   // NOTE: The chat not turned on was this sign in's - the next may find it on (found by review).
   g_chat_off = false;

   document.getElementById( "room_new" ).hidden = false;

   // NOTE: Held first messages belong to the account that wrote them - the next one to sign in
   // on this page must not send them.
   g_dm_pending = { };
   g_dm_declined = { };
   g_dm_shut = { };
   g_keys_offer_later = { };
   g_dm_checked = { };

   // NOTE: What was typed, its undo and an edit open were this account's too - the next could have undone back to its words
   // (found by review, 2026-10-18).
   g_reply = null;

   do_cancel_edit( );
   clear_composer( );
   resize_composer( );

   // NOTE: The next to sign in starts afresh - nothing notified of what this account saw, and its own setting read.
   g_notify_seen = null;
   g_notify_missed = false;
   g_joining = "";
   g_invitations_known = false;

   notify_close( );

   notify_chat_mark( false );

   document.getElementById( "notify_bar" ).hidden = true;

   document.getElementById( "held_list" ).textContent = "";
   document.getElementById( "held_list" ).hidden = true;
   document.getElementById( "thread_sub" ).hidden = true;

   g_invite_messages = [ ];
   g_invitations = [ ];
   g_invite_total = -1;
   g_selected_invite = "";

   g_timeouts_in_row = 0;
   g_resyncing = false;
   g_uncertain_send = null;

   g_announcements = [ ];
   g_announcements_drawn = "";

   document.getElementById( "announcements" ).textContent = "";

   // NOTE: Nothing from this session may be left on screen for the next account - an alert
   // such as "Password changed." was still showing after someone else signed in.
   do_dismiss_alert( );

   g_last_poll = 0;

   document.getElementById( "rail_poll" ).textContent = "";

   close_drawers( false );

   // NOTE: A dialog open as the session ended goes with it - it sat over the sign in, and a room key shared in it stayed in the
   // page (found by review, 2026-10-29). Runs of notices opened were this account's too.
   do_close_room_dialog( );

   document.getElementById( "room_key_dialog" ).hidden = true;

   // NOTE: A poll being written, and an encrypted message's QR code, were this account's too (found by review, 2026-11-01).
   do_close_poll_dialog( );
   do_close_qr_dialog( );
   do_close_scan_dialog( );
   do_close_contact_dialog( );

   chat_room_key_reset( );

   g_room_key_drawn_for = "";
   g_notice_runs_open = { };

   close_react_menu( false );

   g_react_in_flight = false;
   g_last_whole_read = 0;
   g_whole_read_wait = c_whole_read_every_ms;

   close_emoji_panel( false );
   close_emoji_suggest( );

   end_first_load( );

   if( g_console_open )
      do_toggle_console( );

   unlink_consoles( );

   end_log_session( );

   document.getElementById( "chat_view" ).hidden = true;

   document.title = c_chat_title;

   g_signing_out = false;

   signin_show( );
}

// NOTE: On the room open here - see "linked_tab_address( )".
function do_open_linked_tab( )
{
   window.open( linked_tab_address( window.location.href, g_self, g_room ), "_blank" );
}

// NOTE: Once the room asked for has been opened - or found not to be one this user has - the
// "#room=" goes, so a reload opens as usual rather than going back to it.
function forget_asked_room( )
{
   g_asked_room = "";

   try
   {
      history.replaceState( null, "", window.location.pathname + window.location.search );
   }
   catch( e )
   {
   }
}

// ====================================================================
// Request serialisation
// ====================================================================

// NOTE: The CIYAM class keeps one "user_callback" per instance, so two requests in
// flight at once will deliver the second caller's callback the first caller's
// response. That is what made the member list churn: a poll issued the entrance
// request and the room request together, the callbacks crossed, and the members of
// whichever room answered last were written over the other.
//
// Every call through the class is therefore queued, so only one is ever in flight.
var g_request_chain = Promise.resolve( );

// NOTE: Requests are usually quick enough that a spinner would only flash, so one is
// shown only once a request has been outstanding for longer than this.
const c_busy_delay = 1000;

var g_busy_count = 0;
var g_busy_timer = null;

function begin_busy( )
{
   if( ++g_busy_count === 1 )
   {
      g_busy_timer = window.setTimeout( function( )
      {
         var node = document.getElementById( "chat_busy" );

         if( node !== null )
            node.hidden = false;
      }, c_busy_delay );
   }
}

function end_busy( )
{
   if( --g_busy_count > 0 )
      return;

   g_busy_count = 0;

   if( g_busy_timer !== null )
   {
      window.clearTimeout( g_busy_timer );

      g_busy_timer = null;
   }

   var node = document.getElementById( "chat_busy" );

   if( node !== null )
      node.hidden = true;
}

function serialised( fn )
{
   // NOTE: Whether this was queued by the poll is decided now, when it is queued, and
   // applied only while "fn" issues its request - which it does synchronously - so the
   // request log can leave polling out without guessing from the URL.
   var quiet = g_in_poll;

   var run = function( )
   {
      g_request_quiet = quiet;

      try
      {
         return fn( );
      }
      finally
      {
         g_request_quiet = false;
      }
   };

   var wrapped = function( )
   {
      begin_busy( );

      return Promise.resolve( ).then( run ).then(
       function( value ) { end_busy( ); return value; },
       function( error ) { end_busy( ); throw error; } );
   };

   var next = g_request_chain.then( wrapped, wrapped );

   // NOTE: Keep the chain alive even if one request rejects.
   g_request_chain = next.catch( function( ) { } );

   return next;
}

// NOTE: A request's answer, through its callback - or "c_no_answer_error" once it has finished without one. A request that
// failed has no answer at all ("watch_timeouts( )"), so what waited for one waited for ever - and through "serialised( )",
// every request after it too, until a reload (found by review, 2026-11-01). "request" is called at once, so a request queued
// by the poll is still marked as one, and returns the CIYAM class's promise for it.
const c_no_answer_error = "Error: The node did not answer - try again.";

function answer_of( request )
{
   return new Promise( function( resolve )
   {
      var answered = false;

      var unanswered = function( )
      {
         if( !answered )
            resolve( c_no_answer_error );
      };

      Promise.resolve( request( function( response ) { answered = true; resolve( response ); } ) ).then( unanswered, unanswered );
   } );
}

// ====================================================================
// Rooms
// ====================================================================

// NOTE: The first, after a resume, is the resume's own listing ("signin_resumed_listing( )") - in its turn, as a request would be.
function load_rooms( )
{
   var resumed = signin_resumed_listing( );

   return serialised( function( )
   {
      if( resumed !== null )
      {
         // NOTE: Caught and logged, as a request's answer is ("watch_timeouts( )") - found by review.
         try
         {
            on_rooms_response( resumed );
         }
         catch( e )
         {
            console.error( "Error fetching data: ", e );
         }

         return Promise.resolve( );
      }

      return ciyam.fetch_messages( c_lobby_room, "", on_rooms_response );
   } );
}

// NOTE: The chat not turned on - said once, in the thread, and nothing more asked of the node (2026-10-13).
var g_chat_off = false;

function chat_turned_off( )
{
   g_chat_off = true;

   stop_polling( );

   document.getElementById( "thread_off_text" ).textContent = ciyam.is_admin
    ? "The node isn't running its chat (IRC), so there are no rooms or messages here. It's turned on in the node's"
    + " autoscript - its irc_store_or_restore entry."
    : "The node isn't running its chat, so there are no rooms or messages here. Ask whoever looks after the node.";

   // NOTE: Nothing can be made either.
   [ "room_new", "dm_new" ].forEach( function( id ) { document.getElementById( id ).hidden = true; } );

   end_first_load( );
   show_thread_view( );

   window.clearTimeout( g_chat_off_timer );

   g_chat_off_timer = window.setTimeout( chat_look_again, c_chat_off_look_ms );
}

// NOTE: Looked for again now and then (2026-12-25) - a node that has restarted hasn't its chat until it is unlocked and its messages are read.
const c_chat_off_look_ms = 10000;

var g_chat_off_timer = null;

async function chat_look_again( )
{
   if( !g_chat_off || g_signing_out || ( ciyam.sessid === "" ) )
      return;

   var answer = "";

   g_in_poll = true;

   var asked = serialised( function( )
   {
      return ciyam.fetch_messages( c_lobby_room, "", function( response ) { answer = String( response ); } );
   } );

   g_in_poll = false;

   await asked;

   if( !g_chat_off || g_signing_out || ( ciyam.sessid === "" ) )
      return;

   if( is_session_over( answer ) )
      await session_over( );

   if( ( ciyam.sessid !== "" ) && ( ( answer === "" ) || is_error_response( answer ) ) )
   {
      window.clearTimeout( g_chat_off_timer );

      g_chat_off_timer = window.setTimeout( chat_look_again, c_chat_off_look_ms );

      return;
   }

   if( ciyam.sessid === "" )
      return;

   g_chat_off = false;

   document.getElementById( "room_new" ).hidden = false;
   document.getElementById( "dm_new" ).hidden = !dm_allowed( dm_me( ) );

   show_thread_view( );

   on_rooms_response( answer );

   start_polling( );

   g_last_whole_read = 0;
}

function on_rooms_response( response )
{
   if( irc_unavailable( response ) )
   {
      chat_turned_off( );

      return;
   }

   var result = parse_fetch_response( response );

   // NOTE: A failure on the first load keeps the spinner up - the next poll tries again, and
   // the first-load limit still ends it. Ending it here showed "No room selected" to someone
   // who does have rooms, until the next poll found them.
   // NOTE: A time-out has its own notice, from 'note_timeout'.
   if( result.error !== "" )
   {
      // NOTE: This browser blocked from My account on another device (ISS-053) - its session is gone with it, so it is signed
      // out here and told why, not left with the node's words over a chat that can do nothing.
      if( is_blocked_device_error( result.error ) )
      {
         do_disconnect( true ).then( function( ) { set_error( "signin_error", sign_in_error_text( result.error ) ); } );

         return;
      }

      if( is_session_over( response ) )
      {
         session_over( );

         return;
      }

      if( !is_timeout_response( response ) && !busy_passed_over( response, false ) )
         show_alert( result.error, "is-error", true );

      return;
   }

   // NOTE: Defensive - an entrance listing carries room rows. Anything else is a
   // response meant for a different caller and must not be acted on here.
   if( ( result.rooms.length === 0 ) && ( result.messages.length > 0 ) )
      return;

   clear_loading_alert( );

   // NOTE: The room list is polled too - someone with no room open still sees when.
   g_last_poll = Date.now( );

   g_rooms_read_at = Date.now( );

   // NOTE: The entrance listing returns every user, so the invitee picker can be
   // populated from it with no request of its own.
   if( result.members.length > 0 )
   {
      g_known_users = apply_presence( result.members );

      offer_invitees_when_known( );
   }

   {
      g_rooms = derive_room_list( result.rooms );

      chat_displays_ask( );

      // NOTE: A call's messages are not counted as new ("chat_call.js").
      g_rooms.forEach( call_unread_adjust );

      // NOTE: A new invitation arrives as a message in the Admin room, which moves its total
      // in this listing - so it is only read again when that changes, not on every poll.
      var reserved = find_room( c_reserved_room_no );

      if( !ciyam.is_admin && ( reserved !== null ) && ( reserved.total !== g_invite_total ) )
      {
         g_invite_total = reserved.total;

         check_invitations( );
      }

      refresh_invitations( );

      render_rooms( );

      watch_held_rooms( );

      // NOTE: The owner's other keyed rooms looked through as they change, those who joined passed the key (2026-11-07).
      chat_owner_send_keys_away( );

      notify_rooms( );

      show_notify_bar( );

      if( ( g_room !== "" ) || ( g_selected_invite !== "" ) )
         update_thread_meta( );

      // NOTE: The owner can change who may post while others are in the room - so the message
      // box follows the listing, not only a change of room.
      sync_posting_rules( );

      var shown = visible_rooms( g_rooms, ciyam.is_admin );

      // NOTE: Open the room the address asked for, if it is one this user can see; else the first
      // with anything unread, else the first listed - and not over an invitation they are looking at.
      // NOTE: On a phone's rooms (2026-12-04) only the room the address asked for - none opened by itself behind them.
      if( ( g_room === "" ) && ( g_selected_invite === "" ) && ( shown.length > 0 ) )
      {
         var asked = shown.filter( function( entry ) { return entry.room === g_asked_room; } );

         if( asked.length > 0 )
            select_room( asked[ 0 ].room, "" );
         else if( !chat_is_list( ) )
            select_room( shown[ 0 ].room, "" );
      }

      if( g_asked_room !== "" )
         forget_asked_room( );

      // NOTE: With no room to open there is nothing more to wait for - and now "No room
      // selected" is true rather than premature.
      if( g_room === "" )
         end_first_load( );
   }
}

// NOTE: The poll runs every few seconds and these lists are usually identical between
// polls. Rebuilding regardless made both panels visibly flicker, so each render is
// skipped when the data it would draw has not changed.
var g_rooms_drawn = "";
var g_members_drawn = "";

function rooms_signature( )
{
   // NOTE: Whether the keys are read yet - the warnings on conversations that aren't encrypted wait for them (2026-11-29).
   var parts = [ g_room, g_selected_invite, ciyam.is_admin ? "adm" : "std", ( ( g_chat_keys === null ) || g_chat_keys_unread ) ? "keys?" : "keys" ];

   for( var n = 0; n < g_invitations.length; n++ )
      parts.push( "invite:" + g_invitations[ n ].room + ":" + g_invitations[ n ].name + ":" + g_invitations[ n ].inviter );

   // NOTE: What the rail says under a conversation - waiting once confirmed, or who declined.
   parts.push( "held:" + dm_waiting_rooms( ).join( "," ) );

   // NOTE: The display names known - a conversation is shown by its people's (2026-12-21).
   parts.push( "displays:" + JSON.stringify( g_displays ) );

   parts.push( "declined:" + Object.keys( g_dm_declined ).map( function( room ) { return room + "=" + g_dm_declined[ room ].join( "," ); } ).join( ";" ) );

   // NOTE: A direct call, and how far it has got - its row marked while it rings, and once answered (2026-12-19).
   var call = call_for_rail( );

   parts.push( "call:" + ( ( call !== null ) ? ( call.room + "=" + rail_call_state( call.room, call, false ) ) : "" ) );

   for( var i = 0; i < g_rooms.length; i++ )
   {
      var r = g_rooms[ i ];

      // NOTE: The close label too - it moves on by itself, to "Closed" (found by "room_close.js": the rail kept "Closes today").
      // NOTE: And whether it is encrypted here, so the rail's warning goes as its key arrives.
      parts.push( r.room + ":" + r.name + ":" + r.owner + ":" + r.unread + "/" + r.total + ":" + r.posts + ":" + room_close_label( r.closes )
       + ":" + ( chat_room_encrypted( r.room, r ) ? "e" : "" ) );
   }

   return parts.join( "|" );
}

function members_signature( )
{
   // NOTE: The envelopes beside members depend on whether this is a direct message.
   var parts = [ room_is_dm( ) ? "dm" : "room" ];

   for( var i = 0; i < g_members.length; i++ )
      parts.push( g_members[ i ].name + "+" + g_members[ i ].sessions );

   return parts.join( "|" );
}

// NOTE: Updates a list in place rather than emptying and rebuilding it. Clearing a list
// on every poll made the panels visibly blank and repaint, which is distracting when the
// underlying data has barely changed.
//
// Rows already present are kept and only their changed parts are written; rows are moved
// with insertBefore, which relocates an existing element without recreating it, so click
// handlers bound at creation survive and nothing flashes.
function reconcile_list( host, items, key_of, make, update )
{
   var existing = { };

   var child = host.firstElementChild;

   while( child )
   {
      existing[ child.dataset.key ] = child;

      child = child.nextElementSibling;
   }

   var previous = null;

   for( var i = 0; i < items.length; i++ )
   {
      var key = key_of( items[ i ] );

      var node = existing[ key ];

      if( node === undefined )
      {
         node = make( items[ i ] );

         node.dataset.key = key;
      }
      else
         delete existing[ key ];

      update( node, items[ i ] );

      var wanted = ( previous === null ) ? host.firstElementChild : previous.nextElementSibling;

      if( node !== wanted )
         host.insertBefore( node, wanted );

      previous = node;
   }

   for( var gone in existing )
      host.removeChild( existing[ gone ] );
}

function render_rooms( force )
{
   update_drawer_toggles( );

   var signature = rooms_signature( );

   if( !force && ( signature === g_rooms_drawn ) )
      return;

   g_rooms_drawn = signature;

   // NOTE: Invitations first, newest first, then the rooms themselves. They are keyed apart,
   // so when an invitation is taken up its entry is replaced by the room's own. Direct messages
   // - rooms named from their people - have a list of their own, requests first.
   var rooms = visible_rooms( g_rooms, ciyam.is_admin );

   var invites = g_invitations.map( function( invite ) { return { key: "invite:" + invite.room, invite: invite }; } );
   var entries = rooms.map( function( entry ) { return { key: entry.room, room: entry }; } );

   // NOTE: A direct message only when named as one by its owner, or by the sender of a request.
   var is_dm = function( item )
   {
      return item.invite ? dm_trusted( item.invite.name, item.invite.inviter ) : dm_trusted( item.room.name, item.room.owner );
   };
   var is_not_dm = function( item ) { return !is_dm( item ); };

   var key_of = function( item ) { return item.key; };

   reconcile_list( document.getElementById( "room_list" ), invites.filter( is_not_dm ).concat( entries.filter( is_not_dm ) ),
    key_of, make_rail_item, update_rail_item );

   reconcile_list( document.getElementById( "dm_list" ), invites.filter( is_dm ).concat( entries.filter( is_dm ) ),
    key_of, make_rail_item, update_rail_item );

   refresh_invite_actions( );
}

function make_rail_item( item )
{
   var node = document.getElementById( "tpl_room" ).content.cloneNode( true ).querySelector( ".chat-room" );

   if( item.invite )
   {
      node.classList.add( "is-invitation" );

      node.dataset.invite = item.invite.room;

      node.addEventListener( "click", function( event )
      {
         select_invitation( event.currentTarget.dataset.invite );
      } );
   }
   else
   {
      node.dataset.room = item.room.room;

      node.addEventListener( "click", function( event )
      {
         select_room( event.currentTarget.dataset.room, "" );
      } );
   }

   return node;
}

function update_rail_item( node, item )
{
   if( item.invite )
   {
      var dm = dm_trusted( item.invite.name, item.invite.inviter );
      var inviter = person_name( item.invite.inviter, g_displays );

      set_text( node.querySelector( ".chat-room-name" ), dm ? inviter : item.invite.name );

      var sub = node.querySelector( ".chat-room-sub" );

      set_text( sub, dm ? "wants to message you" : ( "invited by " + inviter ) );

      sub.hidden = false;

      node.querySelector( ".chat-room-count" ).hidden = true;

      var label = node.querySelector( ".chat-room-invite" );

      set_text( label, dm ? "Request" : "Invitation" );

      label.hidden = false;

      node.title = dm ? ( inviter + " wants to message you" ) : ( inviter + " invited you to this room" );

      node.classList.toggle( "is-selected", ( item.invite.room === g_selected_invite ) );

      // NOTE: Never a warning - no key reaches an invitation before it is taken up.
      node.querySelector( ".chat-room-unencrypted" ).hidden = true;
      node.querySelector( ".chat-room-call" ).hidden = true;

      return;
   }

   var entry = item.room;

   set_text( node.querySelector( ".chat-room-name" ), dm_trusted( entry.name, entry.owner ) ? dm_title( entry.name, ciyam.username, g_displays ) : entry.name );

   // NOTE: What is new, as a badge, and nothing at none (the UI review, 2026-12-03: "24/24" and "0/24", new of all, read as noise).
   var count = node.querySelector( ".chat-room-count" );
   var unread = badge_text( entry.unread );

   set_text( count, unread );

   count.hidden = ( unread === "" );
   count.title = ( entry.unread === 1 ) ? "1 new message" : ( entry.unread + " new messages" );
   count.classList.toggle( "has-unread", ( unread !== "" ) );

   // NOTE: A new conversation waiting for the others to accept says so.
   // NOTE: One restored after a reload says so only once its member line has confirmed it - and one
   // that someone declined says who.
   var pending = g_dm_pending[ entry.room ];

   var waiting = !!pending && ( pending.checked !== false );

   var declined = g_dm_declined[ entry.room ] || [ ];

   var room_sub = node.querySelector( ".chat-room-sub" );

   // NOTE: A room in its last hour, or closed, says so here (2026-10-30) - an earlier close time is in Room Details.
   var close_state = room_close_state( entry.closes );

   var closing = ( ( close_state === "closing" ) || ( close_state === "closed" ) ) ? room_close_label( entry.closes ) : "";

   // NOTE: The owner's room with members still without its key, as last found - opening it passes the key on (2026-11-05).
   var keyless = owner_keyless_text( g_owner_key_states[ entry.room ] );

   set_text( room_sub, ( declined.length > 0 ) ? ( name_list( declined.map( call_who ) ) + " declined" ) : ( waiting ? "waiting for them to accept"
    : ( ( keyless !== "" ) ? keyless : closing ) ) );

   room_sub.hidden = ( room_sub.textContent === "" );

   // NOTE: The warning for a conversation this browser can't encrypt - without a shared secret with the other person, or the room key
   // (2026-11-29: a mark on those that aren't, not on those that are). None while the keys aren't read, so none shows only to go;
   // and none on Administration, which is never encrypted - a warning that can't be acted on is noise. None either without keys
   // here ("false") - then no room can be, so it is said once, in the room's badge and Room Details (the UI review, 2026-12-03).
   node.querySelector( ".chat-room-unencrypted" ).hidden = !g_chat_keys || g_chat_keys_unread
    || ( entry.room === c_reserved_room_no ) || chat_room_encrypted( entry.room, entry );

   // NOTE: A call there - a direct one ringing or answered, or a group call going, as last found ("chat_call_group.js"). The row tinted,
   // and its mark pulsing while it rings (2026-12-19: a direct call showed nothing in the rail, and a room's small mark was easy to miss).
   var call_state = rail_call_state( entry.room, call_for_rail( ), g_group_calls.hasOwnProperty( entry.room ) );
   var call_mark = node.querySelector( ".chat-room-call" );

   call_mark.hidden = ( call_state === "" );
   call_mark.title = ( call_state === "ringing" ) ? "Call ringing" : "Call in progress";
   call_mark.setAttribute( "aria-label", call_mark.title );

   node.classList.toggle( "is-calling", call_state !== "" );
   node.classList.toggle( "is-ringing", call_state === "ringing" );

   var mark = node.querySelector( ".chat-room-lock" );

   // NOTE: Who may post as a no entry sign or a megaphone, not the padlocks they were - a padlock in the rail is encryption alone
   // (2026-11-21).
   if( entry.posts === "any" )
      mark.hidden = true;
   else
   {
      mark.hidden = false;

      // NOTE: A poll's room (reactions only) as a chart - it was the owner's megaphone, and said so (the UI review, 2026-12-03).
      set_text( mark, ( entry.posts === "none" ) ? "\u26D4" : ( entry.posts === "react" ) ? c_poll_marker : "\uD83D\uDCE3" );

      mark.title = ( entry.posts === "none" ) ? "Locked - nobody can post" : ( entry.posts === "react" ) ? "A poll - votes only"
       : "Only the room owner can post";
   }

   node.classList.toggle( "is-selected", ( entry.room === g_room ) );
}

function set_text( node, text )
{
   if( node.textContent !== text )
      node.textContent = text;
}

// NOTE: The room is read - joined, with a token from an invitation - whatever goes wrong in drawing it (2026-12-15: a page whose markup
// and script were of different versions, a node's files part way through being updated, threw before the read; its next poll then read
// a room not yet joined without the token, and the node said "Unknown room ... (or not joined)"). The error still goes on to be seen.
function select_room( room, token )
{
   if( ( room === "" ) || call_tab_room_away( room ) )
      return;

   // NOTE: As the entrance has them now - reading the room takes them off its count ("look_for_expired( )").
   var entry = find_room( room );
   var unread = entry ? ( entry.unread || 0 ) : 0;

   try
   {
      draw_room( room );
   }
   finally
   {
      g_expired_due = ( ( g_room === room ) && !chat_unseen( ) ) ? unread : 0;
      g_expired_due_at = g_rooms_read_at;

      // NOTE: A token is only supplied when joining from an invitation. It goes
      // in "from", which is how the server recognises a join token.
      if( g_room === room )
         load_messages( ( token !== "" ) ? ( "from=" + token ) : "from=0", true );
   }
}

// NOTE: The room made the open one and drawn, before it is read ("select_room( )").
function draw_room( room )
{
   chat_list_mode( false );

   // NOTE: An edit open in the last room is given up - its text is that room's (found by review, 2026-10-15).
   if( g_edit_unique !== "" )
      do_abandon_edit( );

   close_react_menu( false );

   // NOTE: The room's Technical details closed as another room is opened (2026-12-07, "apps_tech_close( )").
   if( room !== g_room )
      apps_tech_close( document.getElementById( "room_details" ) );

   // NOTE: A room made without keys is asked about again each time it is opened ("chat_offer_encrypt_room( )").
   if( room !== g_room )
      g_encrypt_offered = "";

   // NOTE: A message being scanned in is posted in the room it was scanned in, so it goes with it.
   if( !document.getElementById( "scan_dialog" ).hidden )
      do_close_scan_dialog( );

   // NOTE: An alert about the last room goes with it (2026-10-31) - one shown before any room, about the session, stays.
   var alert = document.getElementById( "chat_alert" );

   if( !alert.hidden && ( alert.dataset.room || "" ) !== "" && ( alert.dataset.room !== room ) )
      alert.hidden = true;

   // NOTE: This user's typing in the last room taken back - to be told anew here, if typed in (found by review).
   if( ( g_typing_sent_at > 0 ) && ( g_room !== "" ) && ( room !== g_room ) )
      tell_typing( g_room, "DELETE" );

   // NOTE: A recording stays with its room, sent or not ("chat_voice.js", 2026-12-28).
   voice_leave_room( room );

   // NOTE: Nor a file chosen there (2026-12-15) - the words stay, but a file sent to the wrong room is worse.
   if( ( room !== g_room ) && ( g_attachment !== null ) )
   {
      g_attachment = null;

      render_attachment_chip( );
   }

   g_room = room;
   g_start_point = "";
   g_expired_due = 0;
   g_expired_shown = [ ];
   g_edit_unique = "";
   g_edit_private = false;
   g_edit_attachment = null;
   g_edit_draft = "";
   g_edit_original = "";
   g_edit_reply = "";
   g_reply = null;
   g_recipients = [ ];

   voice_enter_room( );

   // NOTE: The last room's pinned are not this one's - its first read brings its own; nor its Undo.
   clear_pinned( );

   hide_undo_delete( );

   // NOTE: The last room's members are not this one's - kept, they made a new conversation look
   // "not private" until its own member list arrived. Nor who is typing there.
   g_members = [ ];

   g_typing_sent_at = 0;
   g_typing_members = [ ];

   do_toggle_room_menu( false );

   show_typing( );

   g_selected_invite = "";

   var entry = find_room( room );

   // NOTE: Just joined from an invitation, the room is not in the listing yet - the
   // invitation has its name until the listing catches up.
   var invite = entry ? null : find_invitation( room );

   g_room_name = entry ? entry.name : ( invite ? invite.name : room );
   g_room_owner = entry ? entry.owner : "";

   if( open_drawer( ) === "rail" )
      close_drawers( false );

   close_emoji_panel( false );
   close_emoji_suggest( );

   show_thread_view( );

   show_thread_title( );

   update_thread_meta( );

   document.getElementById( "message_list" ).textContent = "";

   // NOTE: Opened at its last message, wherever the last room was left ("list_keep_end( )").
   g_list_at_end = true;
   g_list_top = 0;

   render_held( );

   render_rooms( true );
   render_composer( );
   apply_posting_rules( );
}

// NOTE: Whether the open room is a direct message - named as one, by an owner it names, and
// with nobody among its members that the name leaves out. A name alone proves nothing: anyone
// can call a room "DM admin + bob" (see "dm_trusted( )").
function room_is_dm( )
{
   return dm_trusted( g_room_name, g_room_owner ) && ( room_outsiders( ).length === 0 );
}

function room_outsiders( )
{
   return dm_outsiders( g_room_name, g_members.map( function( member ) { return member.name; } ) );
}

// NOTE: A direct message is shown as its other people, with a quiet line saying who can read it
// - the whole conversation is private, so there is no mode to switch on. A room that only looks
// like one says who else is in it.
function show_thread_title( )
{
   var is_dm = room_is_dm( );

   document.getElementById( "thread_name" ).textContent = is_dm ? dm_title( g_room_name, ciyam.username, g_displays ) : g_room_name;

   var sub = document.getElementById( "thread_sub" );

   var dm = parse_dm_name( g_room_name );

   var others = ( dm && dm.people ) ? dm.people.filter( function( person ) { return person !== ciyam.username; } ) : [ ];

   var outsiders = dm_trusted( g_room_name, g_room_owner ) ? room_outsiders( ) : [ ];

   // NOTE: Encrypted or not is the badge's to say now ("show_encryption( )"), not this line's (2026-11-02).
   if( is_dm )
      sub.textContent = ( others.length > 0 ) ? ( "Direct message · only you and " + name_list( others ) ) : "Direct message";
   else if( ( outsiders.length > 0 ) && ( chat_room_secret( ) !== "" ) )
      sub.textContent = "Not private - " + name_list( outsiders ) + ( ( outsiders.length === 1 ) ? " is" : " are" )
       + " here too, but cannot read it: it stays encrypted for " + name_list( [ "you" ].concat( others ) );
   else if( outsiders.length > 0 )
      sub.textContent = "Not private - " + name_list( outsiders ) + " can read this too";
   else
      sub.textContent = "";

   // NOTE: Only who it is with - which a phone leaves out, its name above saying as much (2026-11-02).
   sub.classList.toggle( "is-plain", is_dm );

   // NOTE: And when the room closes (2026-10-30).
   var entry = find_room( g_room );

   g_close_label_applied = entry ? room_close_label( entry.closes ) : "";

   if( g_close_label_applied !== "" )
   {
      sub.textContent = ( sub.textContent !== "" ) ? ( sub.textContent + " · " + g_close_label_applied ) : g_close_label_applied;
      sub.classList.remove( "is-plain" );
   }

   sub.hidden = ( sub.textContent === "" );

   show_encryption( );
}

// NOTE: The badge at the right of the bar, the row at the top of the details and a line along the bar's foot, green or amber
// (2026-11-02) - encrypted or not, and in the badge's title and the row who can read it or what would encrypt it.
function show_encryption( )
{
   var badge = ( g_room === "" ) ? null : chat_encryption_badge( );
   var head = document.getElementById( "thread_head" );

   // NOTE: Calls are in an encrypted direct message - so offered as its encryption is shown ("chat_call.js").
   call_show_button( );
   group_call_show_button( );

   // NOTE: The rail's padlocks follow a key or a contact as it changes - redrawn only if one did ("rooms_signature( )").
   render_rooms( );

   head.classList.toggle( "is-encrypted", ( badge !== null ) && badge.locked );
   head.classList.toggle( "is-unencrypted", ( badge !== null ) && !badge.locked );

   [ "encryption_badge", "encryption_row" ].forEach( function( id )
   {
      var element = document.getElementById( id );

      element.hidden = ( badge === null );
      element.classList.toggle( "is-open", ( badge !== null ) && !badge.locked );
   } );

   if( badge === null )
   {
      show_encryption_action( );

      return;
   }

   var button = document.getElementById( "encryption_badge" );

   document.getElementById( "encryption_badge_label" ).textContent = badge.label;
   button.title = badge.detail;
   button.setAttribute( "aria-label", badge.label + " - " + badge.detail );

   document.getElementById( "encryption_row_label" ).textContent = badge.label;
   document.getElementById( "encryption_row_detail" ).textContent = badge.detail;

   show_encryption_action( );
}

// NOTE: The way to My account for what would encrypt the room ("encryption_action( )") - in its details always, and over the message
// box in a direct message (2026-11-05), until put off with "Not now".
function show_encryption_action( )
{
   var action = ( g_room === "" ) ? null : encryption_action( chat_encryption_note( ) );
   var row = document.getElementById( "encryption_row_action" );
   var bar = document.getElementById( "composer_keys" );
   var keyless = ( action === null ) && chat_member_keyless( );

   row.hidden = ( action === null );
   bar.hidden = keyless ? false : ( ( action === null ) || ( parse_dm_name( g_room_name ) === null ) || !!g_keys_offer_later[ g_room ] );

   // NOTE: In a room that is encrypted, a member without its key can't post (2026-11-05) - said over the message box, with
   // the way to the key: accepting it, or the contact codes it needs ("member_keyless_text( )").
   document.getElementById( "composer_keys_later" ).hidden = keyless;

   if( keyless )
   {
      var known = ( chat_member_keyless_kind( ) === "accept" );

      document.getElementById( "composer_keys_text" ).textContent = member_keyless_text( person_name( g_room_owner, g_displays ), known );
      document.getElementById( "composer_keys_go" ).textContent = known ? "Accept the room key" : "Exchange contact codes";
      document.getElementById( "composer_keys_go" ).dataset.keyless = known ? "accept" : "codes";

      row.textContent = "";

      return;
   }

   document.getElementById( "composer_keys_go" ).dataset.keyless = "";

   // NOTE: Emptied when hidden - its words would otherwise still be read as part of the row's.
   row.textContent = ( action !== null ) ? action.label : "";

   if( action === null )
      return;

   document.getElementById( "composer_keys_text" ).textContent = action.text;
   document.getElementById( "composer_keys_go" ).textContent = action.label;
}

// NOTE: As "Account settings" opens My account - in this tab, or its own with ctrl or cmd and click ("apps_go( )").
function do_encryption_action( event )
{
   var keyless = document.getElementById( "composer_keys_go" ).dataset.keyless || "";

   // NOTE: The room key asked about again now - "Not now" put away for this room ("chat_look_for_owner_key( )").
   if( keyless === "accept" )
   {
      delete g_room_key_later[ g_room ];
      delete g_owner_key_looked[ g_room ];

      chat_look_for_owner_key( false );

      return;
   }

   // NOTE: Exchanged here, with the room's owner (2026-11-08) - rather than on My account.
   if( keyless === "codes" )
   {
      do_open_contact_dialog( g_room_owner );

      return;
   }

   var action = encryption_action( chat_encryption_note( ) );

   if( action !== null )
      apps_go( "account", "#" + action.section, event );
}

function do_keys_offer_later( )
{
   g_keys_offer_later[ g_room ] = true;

   show_encryption_action( );
}

// NOTE: The badge clicked - the details, where a phone has them out of sight brought in, with its row shown.
function do_show_encryption( )
{
   // NOTE: A call's own tab has no details to open - said instead.
   if( call_tab_is_own( ) )
   {
      var badge = chat_encryption_badge( );

      if( badge !== null )
         tell_dialog( { title: badge.label, text: badge.detail } );

      return;
   }

   var toggle = document.getElementById( "details_toggle" );

   if( ( toggle.offsetParent !== null ) && ( toggle.getAttribute( "aria-expanded" ) !== "true" ) )
      do_toggle_details( );

   var row = document.getElementById( "encryption_row" );

   row.scrollIntoView( { block: "nearest" } );
   row.classList.remove( "is-flash" );

   // NOTE: Read once between, so taking the class off and putting it back starts the flash again.
   void row.offsetWidth;

   row.classList.add( "is-flash" );
}

function find_room( room )
{
   for( var i = 0; i < g_rooms.length; i++ )
   {
      if( g_rooms[ i ].room === room )
         return g_rooms[ i ];
   }

   return null;
}

// ====================================================================
// Invitations
// ====================================================================

function find_invitation( room )
{
   for( var i = 0; i < g_invitations.length; i++ )
   {
      if( g_invitations[ i ].room === room )
         return g_invitations[ i ];
   }

   return null;
}

// NOTE: A selected invitation shows a join prompt rather than the room - the server refuses
// a non-member's read, so nothing is fetched until the user joins.
function select_invitation( room )
{
   var invite = find_invitation( room );

   if( invite === null )
      return;

   chat_list_mode( false );

   if( g_edit_unique !== "" )
      do_abandon_edit( );

   voice_leave_room( "" );

   g_room = "";
   g_start_point = "";
   g_edit_unique = "";
   g_edit_private = false;
   g_edit_draft = "";
   g_edit_reply = "";
   g_reply = null;
   g_recipients = [ ];
   g_members = [ ];

   clear_pinned( );

   hide_undo_delete( );

   g_selected_invite = room;

   disarm_decline( );

   show_invitation_text( invite );

   var dm = dm_trusted( invite.name, invite.inviter );

   document.getElementById( "invite_join" ).textContent = dm ? "Accept" : "Join room";
   document.getElementById( "invite_join" ).hidden = false;
   document.getElementById( "thread_sub" ).hidden = true;

   if( open_drawer( ) === "rail" )
      close_drawers( false );

   show_thread_view( );
   update_thread_meta( );

   render_members( true );
   render_rooms( true );
}

// NOTE: Who invites, and to what - by display names (2026-12-22), so drawn again as they come.
function show_invitation_text( invite )
{
   // NOTE: A request only when its sender is one of the people it names.
   var dm = dm_trusted( invite.name, invite.inviter );

   document.getElementById( "invite_eyebrow" ).textContent = dm ? "Message request" : "Invitation";
   document.getElementById( "invite_title" ).textContent = dm ? call_who( invite.inviter ) : invite.name;
   document.getElementById( "invite_text" ).textContent = dm ? dm_request_text( invite.inviter, invite.name, ciyam.username, g_displays )
    : ( call_who( invite.inviter ) + " invited you to join this room." );
}

function selected_request( )
{
   var invite = find_invitation( g_selected_invite );

   return ( invite !== null ) && dm_trusted( invite.name, invite.inviter );
}

// NOTE: A decline cannot be taken back - the server refuses any later invitation to that
// room for this user (2026-09-26) - so the first click only arms it, and says so.
const c_decline_confirm_ms = 5000;

var g_decline_armed = 0;

function disarm_decline( )
{
   g_decline_armed = 0;

   document.getElementById( "invite_decline" ).textContent = selected_request( ) ? "Decline and block" : "Decline";
   document.getElementById( "invite_decline_note" ).hidden = true;
}

async function do_decline_invitation( )
{
   var invite = find_invitation( g_selected_invite );

   if( invite === null )
      return;

   if( ( g_decline_armed === 0 ) || ( Date.now( ) - g_decline_armed > c_decline_confirm_ms ) )
   {
      g_decline_armed = Date.now( );

      // NOTE: For a direct message a decline is a block - the server refuses any later
      // invitation to that conversation - so it says so.
      var request = selected_request( );

      document.getElementById( "invite_decline" ).textContent = request ? "Block for good" : "Decline for good";
      document.getElementById( "invite_decline_note" ).textContent = request
       ? ( "Declining blocks this conversation for good - " + call_who( invite.inviter )
       + " can never message you in it again. Click Block for good to confirm." )
       : "Declining cannot be undone - the room cannot invite you again. Click Decline for good to confirm.";
      document.getElementById( "invite_decline_note" ).hidden = false;

      window.setTimeout( function( )
      {
         if( ( g_decline_armed !== 0 ) && ( Date.now( ) - g_decline_armed >= c_decline_confirm_ms ) )
            disarm_decline( );
      }, c_decline_confirm_ms );

      return;
   }

   disarm_decline( );

   var response = "";

   // NOTE: "messages delete <room>" - for someone only invited it declines; for a member
   // it would leave the room. Declining twice is once, so it is tried again where leaving is not ("do_leave_room( )").
   for( var i = 0; i <= c_busy_retry_ms.length; i++ )
   {
      response = String( await serialised( function( )
      {
         return answer_of( function( take ) { return ciyam.delete_message_room( invite.room, take ); } );
      } ) );

      if( !is_irc_lock_refusal( response ) || !await wait_to_retry( i ) )
         break;
   }

   if( is_error_response( response ) )
   {
      show_alert( error_text( response ), "is-error" );

      return;
   }

   // NOTE: Drop it here at once. The server now answers it as ":ignore", so the next read of
   // the Admin room keeps it gone; until then the old ":invite" must not bring it back.
   g_invite_messages = g_invite_messages.filter( function( message )
   {
      return !( message.event && ( message.event.verb === "invite" ) && ( message.event.room === invite.room ) );
   } );

   g_invite_total = -1;
   g_selected_invite = "";

   refresh_invitations( );
   show_thread_view( );
   render_rooms( true );

   show_alert( dm_trusted( invite.name, invite.inviter ) ? ( "Declined and blocked " + call_who( invite.inviter ) + "'s message request." )
    : ( "Declined the invitation to " + invite.name + "." ), "is-info" );

   load_rooms( );
}

function do_join_invitation( )
{
   var invite = find_invitation( g_selected_invite );

   if( invite === null )
      return;

   // NOTE: The inviter's direct message with this person, if one is waiting to be accepted, is accepted with it (2026-11-03:
   // a room's key comes in a direct message from its owner, so an invitation to a keyed room was two to accept - and the key waited
   // until the second was found).
   var dm = parse_dm_name( invite.name ) ? null : dm_existing( [ invite.inviter ], ciyam.username, g_rooms, g_invitations, dm_waiting_rooms( ) );
   var dm_invite = ( dm && ( dm.kind === "request" ) ) ? find_invitation( dm.room ) : null;

   // NOTE: The token goes in "from", which is how the server recognises a join. Once the
   // listing includes the room, the invitation drops out of the rail by itself.
   g_joining = invite.room;

   select_room( invite.room, invite.token );

   if( dm_invite !== null )
      join_quietly( dm_invite );

   load_rooms( );

   // NOTE: Contact codes exchanged with whoever invited them as it is joined, if theirs is not here (2026-11-08: members far
   // apart had no prompt to, and the room's key waited on it) - each sends theirs another way and pastes the other's.
   if( chat_contact_missing( invite.inviter ) )
      do_open_contact_dialog( invite.inviter );
}

// NOTE: The room an invitation is being joined to, until the node answers the join - "" otherwise.
var g_joining = "";

// NOTE: A join the node refused (2026-12-06: an invitation to a room since closed, or no longer taking its people, opened as an empty
// room with the node's own error over it) - back to the invitation, saying it can't be used, Decline left to take it away. Only busy
// (2026-12-29), the invitation is still good.
function join_refused( room, busy )
{
   if( find_invitation( room ) === null )
      return;

   select_invitation( room );

   if( busy )
   {
      show_alert( "The node was busy - press Join again.", "is-info" );

      return;
   }

   document.getElementById( "invite_text" ).textContent = "This invitation can't be used any more - the room may have been closed. "
    + "Decline it to take it away.";
   document.getElementById( "invite_join" ).hidden = true;
}

// NOTE: An invitation accepted without opening its room - its token given in a quiet read, as opening it would.
function join_quietly( invite )
{
   g_in_poll = true;

   serialised( function( )
   {
      return ciyam.fetch_messages( invite.room, "from=" + invite.token, function( ) { } );
   } ).then( function( ) { load_rooms( ); } );

   g_in_poll = false;
}

// NOTE: Only for someone who cannot see the Admin room - admin reads it as a room, and a
// background read would mark its messages read behind their back. Quiet, like polling, so
// it stays out of the console's log.
//
// NOTE: Whole ("from=0") the first time; after that only what is new - no "from" - added to
// what is held, and whole again only when "needs_full_read( )" says a read of what is new
// cannot be trusted (2026-09-27: reading it whole every time was wasteful).
var g_invite_read_whole = false;

function check_invitations( whole )
{
   g_invite_read_whole = !!whole || ( g_invite_messages.length === 0 );

   var options = g_invite_read_whole ? "from=0" : "";

   g_in_poll = true;

   serialised( function( )
   {
      return ciyam.fetch_messages( c_reserved_room_no, options, on_invitations_response );
   } );

   g_in_poll = false;
}

function on_invitations_response( response )
{
   var result = parse_fetch_response( response );

   // NOTE: Forget the total, so the next poll tries again.
   if( result.error !== "" )
   {
      g_invite_total = -1;

      return;
   }

   if( g_invite_read_whole )
      g_invite_messages = result.messages;
   else if( needs_full_read( result.messages ) )
   {
      check_invitations( true );

      return;
   }
   else
      g_invite_messages = merge_new_messages( g_invite_messages, result.messages );

   g_invitations_known = true;

   refresh_invitations( );
}

function refresh_invitations( )
{
   refresh_announcements( );

   var invited_before = g_invitations.map( function( invite ) { return invite.room; } ).join( "," );

   g_invitations = pending_invitations( g_invite_messages, g_rooms, ciyam.username );

   // NOTE: A room key in the open direct message can be for a room just invited to ("chat_offer_room_key( )").
   if( g_invitations.map( function( invite ) { return invite.room; } ).join( "," ) !== invited_before )
   {
      chat_keys_redraw( );

      chat_displays_ask( );
   }

   restore_dm_outcomes( );

   // NOTE: The invitation on screen can be taken up elsewhere - another tab, say.
   if( ( g_selected_invite !== "" ) && ( find_invitation( g_selected_invite ) === null ) )
   {
      g_selected_invite = "";

      show_thread_view( );
   }

   render_rooms( );

   // NOTE: A decline can arrive without the room list changing, so the Join links on screen
   // are brought up to date here too.
   refresh_invite_actions( );
}

// NOTE: Deliberately synchronous, and the dialog is shown before the invitee list is
// populated. Previously this was an async handler that built the list first - so any
// failure in that step rejected the promise, which an inline onclick discards silently,
// and the dialog simply never appeared.
function do_open_create_room( )
{
   g_dialog_mode = "create";

   document.getElementById( "room_dialog_invitees_text" ).textContent = "Invite";

   room_dialog_people_needed( false );

   document.getElementById( "room_dialog_title" ).textContent = "Create a room";
   document.getElementById( "room_dialog_submit" ).textContent = "Create";
   document.getElementById( "room_dialog_name" ).value = "";
   document.getElementById( "room_dialog_name_row" ).hidden = false;
   document.getElementById( "room_dialog_invitees_row" ).hidden = false;

   set_error( "room_dialog_error", "" );
   show_room_problems( null );

   // NOTE: Emptied before the list is drawn so ticks and marks from a previous room are not
   // carried over - the list is otherwise changed in place, keeping them ("set_people( )").
   invite_picker( ).reset( );
   invite_picker( ).set_single( false );

   // NOTE: "Everyone" - its maker is the room's owner (2026-09-28: "Invite everyone").
   invite_picker( ).set_everyone( true );

   document.getElementById( "room_dialog" ).hidden = false;
   document.getElementById( "room_dialog_name" ).focus( );

   load_invitees( );

   refresh_known_users( );
}

// NOTE: The people picker in the room dialog (2026-10-27) - the list it draws keeps the old id, so what is ticked is
// read as before ("ticked_invitees( )"). Choosing in New message says what each choice would open ("mark_new_message( )").
function invite_picker( )
{
   if( g_invite_picker === null )
   {
      g_invite_picker = people_picker( document.getElementById( "room_dialog_picker" ), {
         list_id: "room_dialog_invitees", add_id: "room_dialog_picker_add", done_id: "room_dialog_submit",
         none_text: "No other users to invite.",
         on_change: function( )
         {
            room_dialog_problem( "people", "" );

            if( g_dialog_mode === "dm" )
               mark_new_message( );
         } } );
   }

   return g_invite_picker;
}

// NOTE: Rendered from the user list the poll already collects, so the picker appears
// immediately. Previously this issued its own request, which queued behind whatever the
// poll had in flight and took seconds to appear.
function load_invitees( )
{
   var people = ( g_known_users.length > 0 ) ? g_known_users : g_members;

   // NOTE: Not admin, for a conversation - see "dm_allowed( )".
   if( g_dialog_mode === "dm" )
      people = people.filter( function( person ) { return dm_allowed( dm_me( ), person.name ); } );

   return render_invitees( people );
}

// NOTE: Pick the person; the chat opens the conversation with them, starting it if there is none - see "open_dm( )". One
// person only (2026-10-30: "for Direct Messages you should only choose the one user - otherwise it's a normal room"); a
// group made before then still opens.
function do_open_new_message( )
{
   g_dialog_mode = "dm";

   document.getElementById( "room_dialog_title" ).textContent = "New message";
   document.getElementById( "room_dialog_submit" ).textContent = "Message";
   document.getElementById( "room_dialog_invitees_text" ).textContent = "To";

   room_dialog_people_needed( true );
   document.getElementById( "room_dialog_name_row" ).hidden = true;
   document.getElementById( "room_dialog_invitees_row" ).hidden = false;

   set_error( "room_dialog_error", "" );
   show_room_problems( null );

   invite_picker( ).reset( );
   invite_picker( ).set_single( true );

   document.getElementById( "room_dialog" ).hidden = false;

   load_invitees( );

   mark_new_message( );

   refresh_known_users( );

   // NOTE: Choosing who is all there is to it, so the list is open at once, its search ready - but not on a phone, where it
   // covers the dialog, its title and Cancel (the UI review, 2026-12-03); there "Choose a person" opens it.
   if( !apps_is_phone( ) )
      invite_picker( ).open( );
}

// NOTE: Beside each person, what already exists between you - nobody is hidden, since the same
// list picks the people for a group (2026-09-30: people already in a conversation showed
// as if they were not). And the button says what it will do: open what exists, or start one.
const c_dm_existing_notes = { open: "conversation open", waiting: "waiting for them to accept", request: "wants to message you" };

function mark_new_message( )
{
   var waiting = dm_waiting_rooms( );

   var boxes = document.querySelectorAll( "#room_dialog_invitees .chat-invitee-check" );

   var ticked = [ ];

   for( var i = 0; i < boxes.length; i++ )
   {
      var box = boxes[ i ];

      var label = box.closest( ".chat-recipient" );

      var note = label.querySelector( ".chat-invitee-note" );

      if( note === null )
      {
         note = document.createElement( "span" );
         note.className = "chat-invitee-note";

         label.appendChild( note );
      }

      var existing = dm_existing( [ box.value ], ciyam.username, g_rooms, g_invitations, waiting );

      note.textContent = c_dm_existing_notes[ existing.kind ] || "";
      note.hidden = ( note.textContent === "" );

      if( box.checked )
         ticked.push( box.value );
   }

   var chosen = ( ticked.length > 0 ) ? dm_existing( ticked, ciyam.username, g_rooms, g_invitations, waiting ) : { kind: "" };

   document.getElementById( "room_dialog_submit" ).textContent = ( chosen.kind !== "" ) ? "Open conversation" : "Message";
}

function submit_new_message( )
{
   var names = ticked_invitees( );

   if( !show_room_problems( room_dialog_problems( "dm", "", names.length ) ) )
      return;

   do_close_room_dialog( );

   return open_dm( names );
}

// NOTE: Who "dm_allowed( )" asks about - admin by the session as well as by name, should admin's
// session carry no username (found by review).
function dm_me( )
{
   return ciyam.is_admin ? c_admin_username : ciyam.username;
}

// NOTE: The conversation with exactly these people - found by its name, or waiting as their
// request, or else started: a room named from them, with them invited. Its first messages are
// held until they accept - see "g_dm_pending".
async function open_dm( people )
{
   var others = dm_people( people ).filter( function( person ) { return person !== ciyam.username; } );

   if( others.length === 0 )
      return;

   // NOTE: Not with admin, nor for admin - the server refuses it (2026-10-05).
   if( !others.every( function( person ) { return dm_allowed( dm_me( ), person ); } ) )
   {
      show_alert( dm_allowed( dm_me( ) ) ? "Admin is for administration - there are no direct messages with admin."
       : "Admin is for administration - direct messages are for everyday accounts.", "is-error" );

      return;
   }

   // NOTE: A conversation - open, or waiting for them - or their request to the user.
   var existing = dm_existing( others, ciyam.username, g_rooms, g_invitations, dm_waiting_rooms( ) );

   if( existing.kind === "request" )
   {
      select_invitation( existing.room );

      return;
   }

   if( existing.kind !== "" )
   {
      select_room( existing.room, "" );

      return;
   }

   var started = await start_dm( others );

   if( started.problem !== "" )
   {
      show_alert( started.problem, "is-error" );

      return;
   }

   // NOTE: Signed out meanwhile ("start_dm( )").
   if( started.room === "" )
      return;

   await open_new_room( started.reply );

   // NOTE: A group is encrypted from the start when it can be - a room key made for it and sent to each of them
   // (2026-10-27). Not asked: with everyone's public key here, nothing is lost, and the line under it says so.
   if( ( others.length > 1 ) && chat_can_encrypt_for( others ) )
      chat_encrypt_group( started.room, others );
}

// NOTE: A conversation with "others" started - not opened - its first messages held until they accept ("g_dm_pending").
// "room", and the server's "reply" to open it with; or "problem", in plain words.
async function start_dm( others )
{
   var everyone = others.concat( [ ciyam.username ] );

   // NOTE: Two people - the server's direct message, ".<the other>"; a group - the prototype's room
   // ("dm_create_text( )"), until the server has groups.
   var name = dm_create_text( everyone, ciyam.username );

   // NOTE: Too many names to fit a room name - see "dm_room_name( )".
   if( name === "" )
      return { room: "", reply: "", problem: "That is too many people for a direct message - it fits two, or three with short names."
       + " Create a room for a bigger group." };

   ciyam.error = "";

   var reply = "";

   // NOTE: One request makes the room and invites its people ("dm_create_options( )").
   var options = dm_create_options( name, others );

   // NOTE: Signed out meanwhile - not the next account's to wait on ("g_chat_keys_read" moves at each sign out; found by review).
   var read = g_chat_keys_read;

   await serialised( function( )
   {
      return ciyam.create_message( c_lobby_room, options, function( response )
      {
         reply = String( response );
      } );
   } );

   // NOTE: In plain words - someone not signed in yet, a conversation that already exists, or a group's
   // name another room holds ("dm_create_problem( )").
   if( is_error_response( reply ) || ( ciyam.error !== "" ) )
      return { room: "", reply: "", problem: is_error_response( reply ) ? dm_create_problem( reply, others ) : ciyam.error };

   var room = reply.trim( ).replace( /^:/, "" ).split( "-" )[ 0 ];

   if( !/^\d{7}$/.test( room ) )
      return { room: "", reply: "", problem: "The conversation could not be started - the server answered: " + reply.trim( ) };

   // NOTE: Made, but the other not told of it - so they are now. There is only the one conversation between two, so no other to start.
   var missed = ( error_after_first_line( reply ) !== "" ) ? ( await invite_all( room, others, "0", true ) ) : { problem: "" };

   if( read !== g_chat_keys_read )
      return { room: "", reply: "", problem: "" };

   if( missed.problem !== "" )
   {
      var untold = is_busy_refusal( missed.problem ) ? ( "The node was too busy to tell " + name_list( others ) + " of the conversation." )
       : ( "The conversation was made, but " + name_list( others ) + " may not have been told of it." );

      return { room: "", reply: "", problem: untold + " Make a room for it instead." };
   }

   reply = reply.trim( ).split( "\n" )[ 0 ];

   g_dm_pending[ room ] = { waiting: others, texts: [ ], total: -1, checked: true };
   g_dm_checked[ room ] = true;

   return { room: room, reply: reply, problem: "" };
}

// NOTE: What is held for the open conversation, and who it is waiting for.
function render_held( )
{
   var host = document.getElementById( "held_list" );

   var pending = g_dm_pending[ g_room ];

   // NOTE: Restored after a reload and not yet confirmed - nothing until its member line is read.
   if( pending && ( pending.checked === false ) )
      pending = null;

   var shut = !pending && !!g_dm_shut[ g_room ];

   host.textContent = "";
   host.hidden = !pending && !shut;

   if( !pending )
   {
      if( shut )
      {
         var gone = document.createElement( "div" );

         gone.className = "chat-held-note";
         gone.textContent = name_list( g_dm_declined[ g_room ] ) + " declined this conversation, so nothing sent here reaches them.";

         host.appendChild( gone );
      }

      return;
   }

   var note = document.createElement( "div" );

   note.className = "chat-held-note";

   var who = name_list( pending.waiting );

   if( pending.texts.length === 0 )
      note.textContent = "Waiting for " + who + " to accept. Anything you send now is held here, and sent when they do.";
   else
      note.textContent = "Waiting for " + who + " to accept - " + ( ( pending.texts.length === 1 ) ? "this is" : "these are" )
       + " sent when they do. Held on this page only: reloading it loses " + ( ( pending.texts.length === 1 ) ? "it." : "them." );

   host.appendChild( note );

   pending.texts.forEach( function( text )
   {
      var held = document.createElement( "div" );

      held.className = "chat-held-message";

      // NOTE: A room key cut short, as in the conversation ("room_key_masked( )").
      draw_formatted( held, format_pieces( room_key_masked( reply_words( text ) ) ), true );

      host.appendChild( held );
   } );
}

// NOTE: Each read of a waiting conversation - open, or checked in the background - looks for
// the others' ":joined", and at its member line. Once all have joined, what was held is sent, in order.
function note_dm_joins( room, messages, members )
{
   var pending = g_dm_pending[ room ];

   if( !pending )
      return;

   pending.waiting = dm_waiting_for( messages, pending.waiting, members );

   var was_checked = ( pending.checked !== false );

   pending.checked = true;

   if( !was_checked )
      render_rooms( true );

   if( pending.waiting.length > 0 )
   {
      if( room === g_room )
         render_held( );

      return;
   }

   delete g_dm_pending[ room ];

   send_held( room, pending );
}

// NOTE: What was held for a conversation, sent in order once nobody is left to wait for - after the
// last join, or a decline by the last still to answer ("restore_dm_outcomes( )").
function send_held( room, pending )
{
   // NOTE: Sealed as any other message there would be ("chat_keys.js") - with the other person, or a group's room key (a group's
   // held messages went as they were - found 2026-10-27).
   var secret = chat_secret_for_room( room );

   // NOTE: Each resolves with its text if it was not sent - an error, a time-out, no answer, or too long to seal.
   var sends = pending.texts.map( function( text )
   {
      return chat_seal_with( secret, text ).then( function( sealing )
      {
         return new Promise( function( resolve )
         {
            var answered = false;

            // NOTE: Nor a room key that could not be sealed - never sent in the clear ("chat_send_room_key( )"), nor anything while
            // the keys are not known here (found by review, 2026-11-06).
            if( ( sealing.sealed && ( sealing.text === "" ) )
             || ( !sealing.sealed && ( ( room_key_in_message( text ) !== null ) || chat_keys_unknown( ) ) ) )
            {
               resolve( text );

               return;
            }

            var sent = sealing.sealed ? sealing.text : escape_message_text( text );

            serialised( function( )
            {
               return ciyam.create_message( room, send_message_options( sent, "", [ ] ), function( response )
               {
                  answered = true;

                  resolve( is_error_response( response ) ? text : "" );
               } );
            } ).then( function( ) { if( !answered ) resolve( text ); }, function( ) { if( !answered ) resolve( text ); } );
         } );
      } );
   } );

   Promise.all( sends ).then( function( results )
   {
      var lost = results.filter( function( text ) { return text !== ""; } );

      if( lost.length > 0 )
         show_alert( ( ( lost.length === 1 ) ? "A held message could not be sent: " : ( lost.length + " held messages could not be sent: " ) )
          + lost.map( function( text ) { return "\u201C" + room_key_masked( reply_words( text ) ) + "\u201D"; } ).join( ", " )
          + " - please send again.", "is-error" );

      if( ( room === g_room ) && ( pending.texts.length > 0 ) )
         load_messages( "from=0", true );
   } );

   if( room === g_room )
      render_held( );

   render_rooms( true );
}

// NOTE: A waiting conversation that is not open is read again only when its total in the
// listing moves - which a ":joined" does. Quiet, like the poll it comes from.
function watch_held_rooms( )
{
   Object.keys( g_dm_pending ).forEach( function( room )
   {
      var entry = find_room( room );

      var pending = g_dm_pending[ room ];

      if( ( room === g_room ) || ( entry === null ) || ( entry.total === pending.total ) )
         return;

      // NOTE: Kept only once read - a read that failed, or had no answer, is tried again at the next poll (found by review, 2026-11-13:
      // a join missed that way left what was held for them unsent).
      var total_before = pending.total;
      var read = false;

      pending.total = entry.total;

      g_in_poll = true;

      serialised( function( )
      {
         return ciyam.fetch_messages( room, "from=0", function( response )
         {
            var result = parse_fetch_response( response );

            read = ( result.error === "" );

            if( ( result.error === "" ) && ( result.rooms.length === 0 ) )
               note_dm_joins( room, result.messages, result.members );
         } );
      } ).then( function( )
      {
         if( !read && ( g_dm_pending[ room ] === pending ) )
            pending.total = total_before;
      } );

      g_in_poll = false;
   } );
}

// NOTE: The conversations known to be waiting - not one restored after a reload until its member line
// has confirmed it (found by review: it read as waiting meanwhile).
function dm_waiting_rooms( )
{
   return Object.keys( g_dm_pending ).filter( function( room ) { return g_dm_pending[ room ].checked !== false; } );
}

// NOTE: After each read of the reserved room - what became of the conversations this user started
// ("dm_invite_outcomes( )"). A decline is marked, and takes whoever declined out of what is waiting,
// with anything held only for them - which says so. One still waiting is restored after a reload,
// unchecked until its member line is read ("watch_held_rooms( )"), so what is sent there is held
// again rather than posted where they cannot see it.
function restore_dm_outcomes( )
{
   var outcomes = dm_invite_outcomes( g_invite_messages, dm_me( ) );

   var declined = { };
   var shut = { };

   Object.keys( outcomes ).forEach( function( room )
   {
      var entry = find_room( room );

      // NOTE: Only a conversation this user is still in, and one that is truly a direct message.
      if( ( entry === null ) || !dm_trusted( entry.name, entry.owner ) )
         return;

      var outcome = outcomes[ room ];

      var still = outcome.invited.filter( function( name ) { return outcome.declined.indexOf( name ) < 0; } );

      if( outcome.declined.length > 0 )
      {
         declined[ room ] = outcome.declined;

         if( still.length === 0 )
            shut[ room ] = true;
      }

      var pending = g_dm_pending[ room ];

      if( pending )
      {
         var after = dm_after_declines( pending.waiting, outcome );

         pending.waiting = after.waiting;

         if( after.held !== "keep" )
         {
            delete g_dm_pending[ room ];

            if( after.held === "send" )
               send_held( room, pending );
            else if( pending.texts.length > 0 )
               show_alert( name_list( outcome.declined ) + " declined - " + ( ( pending.texts.length === 1 ) ? "the message held for them was"
                : ( pending.texts.length + " messages held for them were" ) ) + " not sent.", "is-error" );
         }

         return;
      }

      if( g_dm_checked[ room ] )
         return;

      g_dm_checked[ room ] = true;

      if( still.length > 0 )
         g_dm_pending[ room ] = { waiting: still, texts: [ ], total: -1, checked: false };
   } );

   g_dm_declined = declined;
   g_dm_shut = shut;

   if( g_room !== "" )
      render_held( );
}

function do_open_rename_room( )
{
   g_dialog_mode = "rename";

   document.getElementById( "room_dialog_title" ).textContent = "Rename this room";
   document.getElementById( "room_dialog_submit" ).textContent = "Rename";
   document.getElementById( "room_dialog_name" ).value = g_room_name;
   document.getElementById( "room_dialog_name_row" ).hidden = false;
   document.getElementById( "room_dialog_invitees_row" ).hidden = true;

   set_error( "room_dialog_error", "" );
   show_room_problems( null );

   document.getElementById( "room_dialog" ).hidden = false;
   document.getElementById( "room_dialog_name" ).focus( );
}

// ====================================================================
// Announcements - a prototype
// ====================================================================

// NOTE: Admin's messages in the Admin room, from the same background read as invitations.
// Admin reads the Admin room as a room, so sees none of this.
function refresh_announcements( )
{
   var list = ciyam.is_admin ? [ ] : pending_announcements( g_invite_messages, read_dismissed( ) );

   var signature = announcements_signature( list );

   if( signature === g_announcements_drawn )
      return;

   g_announcements = list;
   g_announcements_drawn = signature;

   render_announcements( );
}

function announcements_signature( list )
{
   return list.map( function( m ) { return m.unique + ( m.edited ? "*" : "" ) + m.text; } ).join( "\n" );
}

function dismissed_key( )
{
   return account_storage_key( c_storage_dismissed_by_name, ciyam.username, ciyam.is_admin );
}

function read_dismissed( )
{
   try
   {
      return parse_dismissed( localStorage.getItem( dismissed_key( ) ) );
   }
   catch( e )
   {
      return [ ];
   }
}

// NOTE: One card, as the strip shows it and as admin's preview shows it. "when" is the text
// for its time; "private" marks one sent to named people.
function build_announcement_card( text, when, when_title, is_private )
{
   var node = document.getElementById( "tpl_announcement" ).content.cloneNode( true ).querySelector( ".chat-announcement" );

   var stamp = node.querySelector( ".chat-announcement-when" );

   stamp.textContent = when;
   stamp.title = when_title || "";

   draw_message_text( node.querySelector( ".chat-announcement-text" ), text );

   // NOTE: One admin sent to named people, rather than to everyone.
   if( is_private )
      node.querySelector( ".chat-announcement-label" ).textContent = "Announcement · to you";

   return node;
}

// NOTE: Past two, the stack is collapsed to the newest two with "Show N more" - and with two
// or more there is a heading with the count and "Dismiss all". "announcement_stack( )" decides.
var g_announcements_expanded = false;

var g_dismiss_all_timer = null;

function render_announcements( )
{
   var host = document.getElementById( "announcements" );

   host.textContent = "";

   disarm_dismiss_all( );

   if( g_announcements.length <= c_announcements_collapsed )
      g_announcements_expanded = false;

   if( g_announcements.length >= 2 )
   {
      var head = document.createElement( "div" );

      head.className = "chat-announcements-head";

      var count = document.createElement( "span" );

      count.className = "chat-announcements-count";
      count.textContent = "Announcements · " + g_announcements.length;

      var all = document.createElement( "button" );

      all.type = "button";
      all.id = "announcements_dismiss_all";
      all.className = "chat-btn chat-btn--small chat-announcements-all";
      all.textContent = "Dismiss all";
      all.title = "Dismiss every announcement - they will not be shown again on this device";

      all.addEventListener( "click", do_dismiss_all_announcements );

      head.appendChild( count );
      head.appendChild( all );

      host.appendChild( head );
   }

   var stack = announcement_stack( g_announcements, g_announcements_expanded );

   stack.shown.forEach( function( message )
   {
      var node = build_announcement_card( message.text,
       day_label( message.unique ) + " " + unique_to_time( message.unique ).substring( 0, 5 ),
       unique_to_full( message.unique ), message.private );

      var ok = node.querySelector( ".chat-announcement-ok" );

      ok.title = "Dismiss - it will not be shown again on this device";

      ok.addEventListener( "click", function( ) { do_dismiss_announcement( message.unique ); } );

      host.appendChild( node );
   } );

   if( ( stack.more > 0 ) || g_announcements_expanded )
   {
      var toggle = document.createElement( "button" );

      toggle.type = "button";
      toggle.id = "announcements_more";
      toggle.className = "chat-announcements-more";
      toggle.textContent = g_announcements_expanded ? "Show fewer" : ( "Show " + stack.more + " more" );
      toggle.setAttribute( "aria-expanded", g_announcements_expanded ? "true" : "false" );

      toggle.addEventListener( "click", function( )
      {
         g_announcements_expanded = !g_announcements_expanded;

         render_announcements( );

         document.getElementById( "announcements_more" ).focus( );
      } );

      host.appendChild( toggle );
   }

   show_thread_view( );
}

// NOTE: Two clicks, as Decline is - they go for good on this device, and a slip of the pointer
// should not lose ones not yet read.
function do_dismiss_all_announcements( )
{
   var button = document.getElementById( "announcements_dismiss_all" );

   if( g_dismiss_all_timer === null )
   {
      button.textContent = "Dismiss all " + g_announcements.length + "?";
      button.classList.add( "is-armed" );

      g_dismiss_all_timer = window.setTimeout( disarm_dismiss_all, 5000 );

      return;
   }

   disarm_dismiss_all( );

   var dismissed = read_dismissed( );

   g_announcements.forEach( function( message ) { dismissed = add_dismissed( dismissed, message.unique ); } );

   try
   {
      localStorage.setItem( dismissed_key( ), JSON.stringify( dismissed ) );
   }
   catch( e )
   {
   }

   g_announcements = [ ];
   g_announcements_drawn = announcements_signature( g_announcements );

   render_announcements( );
}

function disarm_dismiss_all( )
{
   if( g_dismiss_all_timer !== null )
   {
      window.clearTimeout( g_dismiss_all_timer );

      g_dismiss_all_timer = null;
   }

   var button = document.getElementById( "announcements_dismiss_all" );

   if( button !== null )
   {
      button.textContent = "Dismiss all";
      button.classList.remove( "is-armed" );
   }
}

// NOTE: What admin is about to post in the Admin room, shown as everyone else will see it -
// the card, and who will see it. Only for admin, in the Admin room, with something typed.
function update_announcement_preview( )
{
   var host = document.getElementById( "announcement_preview" );
   var input = document.getElementById( "composer_input" );

   // NOTE: As it will be sent, whichever way the box shows it.
   var text = composer_message( );

   var showing = ciyam.is_admin && is_reserved_room( g_room ) && ( input.value.trim( ) !== "" ) && !input.disabled;

   host.hidden = !showing;

   var holder = document.getElementById( "announcement_preview_card" );

   holder.textContent = "";

   if( !showing )
      return;

   var others = g_recipients.filter( function( name ) { return name !== ciyam.username; } );

   var card = build_announcement_card( text, "now", "", others.length > 0 );

   card.querySelector( ".chat-announcement-ok" ).hidden = true;

   holder.appendChild( card );

   set_text( document.getElementById( "announcement_preview_audience" ), announcement_audience( g_recipients, ciyam.username ) );
}

// NOTE: Remembered in this browser only - on another device it shows again.
function do_dismiss_announcement( unique )
{
   try
   {
      localStorage.setItem( dismissed_key( ), JSON.stringify( add_dismissed( read_dismissed( ), unique ) ) );
   }
   catch( e )
   {
   }

   // NOTE: Hidden at once even if the browser would not save it - it then returns next time.
   g_announcements = g_announcements.filter( function( m ) { return m.unique !== unique; } );
   g_announcements_drawn = announcements_signature( g_announcements );

   render_announcements( );
}

// NOTE: Invites to the room already open, using the "for" option on a messages PATCH that
// Added to the server on 2026-09-24. Reuses the create dialog without its name field, and offers
// only people who are not already members - inviting a member again would just issue a
// token they have no use for.
function do_open_invite( )
{
   if( ( g_room === "" ) || is_reserved_room( g_room ) )
      return;

   g_dialog_mode = "invite";

   document.getElementById( "room_dialog_invitees_text" ).textContent = "Invite";

   room_dialog_people_needed( true );

   document.getElementById( "room_dialog_title" ).textContent = "Invite to " + g_room_name;
   document.getElementById( "room_dialog_submit" ).textContent = "Invite";
   document.getElementById( "room_dialog_name_row" ).hidden = true;
   document.getElementById( "room_dialog_invitees_row" ).hidden = false;

   set_error( "room_dialog_error", "" );
   show_room_problems( null );

   invite_picker( ).reset( );
   invite_picker( ).set_single( false );

   // NOTE: "Everyone" not in the room or invited already - for its owner or admin (2026-09-28: "Invite everyone"); those
   // in it were left out of the list, and it is offered once those invited are greyed, as their receipts arrive - before that it
   // would tick them too (found by review, 2026-11-02; "mark_already_invited( )").
   invite_picker( ).set_everyone( false );

   document.getElementById( "room_dialog" ).hidden = false;

   render_invite_candidates( );

   invite_picker( ).open( );

   mark_already_invited( g_room );

   refresh_known_users( );
}

// NOTE: The room dialog drawn at once from the people already known, then the people read afresh - anyone who signed in since the
// last poll is then offered, those ticked and marked kept (found 2026-11-11: one who signed in just before the dialog opened was not
// offered). Once only: the poll stops while a dialog is open. Only the people taken from it - not the room list's other work (found
// by review, 2026-11-13: passing room keys, invitations and the rest, ahead of what the dialog was opened for) - quietly, as a poll
// is, and not waited for, so the list is never held back by it.
function refresh_known_users( )
{
   var asked_for = ciyam.access;

   g_in_poll = true;

   serialised( function( )
   {
      return ciyam.fetch_messages( c_lobby_room, "", function( response )
      {
         if( ciyam.access !== asked_for )
            return;

         var result = parse_fetch_response( String( response ) );

         if( ( result.error === "" ) && ( result.members.length > 0 ) )
         {
            g_known_users = apply_presence( result.members );

            offer_invitees_when_known( );
         }
      } );
   } );

   g_in_poll = false;
}

// NOTE: Everyone known but the room's members.
function render_invite_candidates( )
{
   var members = { };

   for( var i = 0; i < g_members.length; i++ )
      members[ g_members[ i ].name ] = true;

   var candidates = ( g_known_users.length > 0 ) ? g_known_users : [ ];

   return render_invitees( candidates.filter( function( user ) { return !members[ user.name ]; } ) );
}

// NOTE: The server accepts the same invitation twice without complaint, so the picker
// stops it instead. This user's Admin room holds an ":issued" receipt for every
// invitation they sent; anyone already invited to this room is shown but cannot be ticked.
// The dialog is drawn first and marked when the receipts arrive, so a slow fetch never
// delays it. Invitations sent by someone else are not visible here - see ISS-017.
function mark_already_invited( room )
{
   var answered = false;

   // NOTE: Everyone given back whatever the answer, or none - held back meanwhile, it could otherwise stay hidden (found by review).
   var offer_everyone = function( )
   {
      if( ( g_dialog_mode === "invite" ) && ( g_room === room ) && !document.getElementById( "room_dialog" ).hidden )
         invite_picker( ).set_everyone( chat_is_room_owner( ) || ciyam.is_admin );
   };

   serialised( function( )
   {
      return ciyam.fetch_messages( c_reserved_room_no, "from=0", function( response )
      {
         answered = true;

         if( is_error_response( response ) )
         {
            offer_everyone( );

            return;
         }

         // NOTE: The dialog may have been closed or switched to another room meanwhile.
         if( ( g_dialog_mode !== "invite" ) || ( g_room !== room ) || document.getElementById( "room_dialog" ).hidden )
            return;

         var invited = invited_to_room( parse_fetch_response( response ).messages, room );

         Object.keys( invited ).forEach( function( name )
         {
            if( invited[ name ] )
               invite_picker( ).mark_unavailable( name, "invited", "Already invited to this room" );
         } );

         invite_picker( ).set_everyone( chat_is_room_owner( ) || ciyam.is_admin );
      } );
   } ).then( function( )
   {
      if( !answered )
         offer_everyone( );
   } );
}

function ticked_invitees( )
{
   var checks = document.querySelectorAll( "#room_dialog_invitees .chat-invitee-check" );

   var names = [ ];

   for( var i = 0; i < checks.length; i++ )
   {
      if( checks[ i ].checked )
         names.push( checks[ i ].value );
   }

   return names;
}

async function submit_invite( )
{
   var names = ticked_invitees( );

   if( !show_room_problems( room_dialog_problems( "invite", "", names.length ) ) )
      return;

   ciyam.error = "";

   var room = g_room;
   var room_name = g_room_name;
   var invited = "";

   // NOTE: To read the room from the next message on - what they would have seen had they joined now ("invitees_option( )").
   var start = g_start_point || "0";

   // NOTE: Not pressed again while they are asked for - the second time is refused, as they are invited by then (found by review, 2026-12-30).
   var submit = document.getElementById( "room_dialog_submit" );

   submit.disabled = true;

   // NOTE: Through the queue like every other request (ISS-005).
   var asked = await invite_all( room, names, start );

   submit.disabled = false;

   if( asked.gone )
      return;

   // NOTE: Closed meanwhile, or opened for something else - so not this one's to close, or to say anything in (found by review).
   var is_open = ( g_dialog_mode === "invite" ) && ( g_room === room ) && !document.getElementById( "room_dialog" ).hidden;

   var problem = "";

   // NOTE: No answer at all calls nothing back and sets no error ("fetch( )" in "ciyam.js") - said, not left showing nothing
   // (found by review, 2026-11-13).
   if( ciyam.error !== "" )
      problem = ciyam.error;
   else if( asked.problem === c_no_answer_error )
      problem = "The node didn't answer - check whether they were invited, then try again.";
   else if( is_busy_refusal( asked.problem ) )
      problem = ( ( asked.told.length > 0 ) ? "The node is busy, so not everyone was invited" : "The node is busy, so no one was invited" ) + " - try again.";
   else if( asked.problem !== "" )
      problem = error_text( asked.problem );

   if( problem === "" )
   {
      if( is_open )
         do_close_room_dialog( );

      invited = "Invited " + names.join( ", " ) + " to " + room_name + ".";

      show_alert( invited, "is-info" );
   }
   else if( is_open )
   {
      // NOTE: Only those still to be invited left ticked, for trying again.
      asked.told.forEach( function( name )
      {
         invite_picker( ).mark_unavailable( name, "invited", "Already invited to this room" );
      } );

      set_error( "room_dialog_error", problem );
   }
   else
      show_alert( problem, "is-error" );

   // NOTE: The invitation is posted as a system event, so a reload shows the
   // receipt without waiting for the next poll.
   if( ( asked.told.length > 0 ) && ( room === g_room ) )
      load_messages( "from=0", true );

   // NOTE: Those invited to a room with a key are sent it too (2026-10-28) - after the invitation, as it queues its own.
   if( asked.told.length > 0 )
   {
      var sent = await chat_send_key_to_invited( room, asked.told );

      if( sent !== "" )
         chat_room_key_sent( room, sent, ( invited !== "" ) ? invited : ( is_open ? "" : problem ) );
   }
}

// NOTE: The names added to the list, which is changed in place - what is ticked and marked kept ("set_people( )" in "picker.js").
// NOTE: Never admin, nor this user - Everyone included, as for a poll's voters ("invitable_names( )").
function render_invitees( members )
{
   return invite_picker( ).set_people( invitable_names( members, ciyam.username ).map( function( name ) { return { name: name }; } ),
    ( g_dialog_mode === "dm" ) ? "No one else to message yet." : "No other users to invite." );
}

// NOTE: The dialog opened before the first poll had brought anyone - its list offered now they are known (found 2026-10-27:
// opening New message straight after a reload showed no one, and stayed that way); and anyone newly known added to it, the rows
// there left as they are - ticked, marked, focused (found by review, 2026-11-13). Only someone new is read for being invited already.
function offer_invitees_when_known( )
{
   if( ( g_invite_picker === null ) || document.getElementById( "room_dialog" ).hidden )
      return;

   if( g_dialog_mode === "invite" )
   {
      if( render_invite_candidates( ).length > 0 )
      {
         // NOTE: Everyone offered again once those already invited are marked, so it cannot tick them (found by review).
         invite_picker( ).set_everyone( false );

         mark_already_invited( g_room );
      }
   }
   else if( ( g_dialog_mode === "dm" ) || ( g_dialog_mode === "create" ) )
   {
      if( ( load_invitees( ).length > 0 ) && ( g_dialog_mode === "dm" ) )
         mark_new_message( );
   }
}

// NOTE: Bound to "blur" rather than "input". Validating on every keystroke meant the
// error appeared while the name was still half typed - a space between words fails the
// rules until the next word is started. Submitting validates as well, so nothing gets
// through unchecked. The value is trimmed first because that is what is submitted.
function do_validate_room_name( )
{
   var name = document.getElementById( "room_dialog_name" ).value.trim( );

   room_dialog_problem( "name", ( name !== "" ) ? room_name_problem( name ) : "" );
}

// NOTE: Typing clears a standing error so the message goes away as it is corrected,
// without a new one appearing mid-word.
function do_clear_room_name_error( )
{
   room_dialog_problem( "name", "" );
   set_error( "room_dialog_error", "" );
}

// NOTE: The room dialog's parts and where each says what it lacks ("room_dialog_problems( )") - the poll dialog's pattern
// (2026-11-04).
const c_room_dialog_parts = [
   { key: "name", error: "room_dialog_name_error", field: "room_dialog_name" },
   { key: "people", error: "room_dialog_people_error", field: "room_dialog_picker_add" } ];

function room_dialog_problem( key, said )
{
   c_room_dialog_parts.forEach( function( part )
   {
      if( part.key !== key )
         return;

      document.getElementById( part.error ).textContent = said;

      var field = document.getElementById( part.field );

      if( field !== null )
      {
         if( said )
            field.setAttribute( "aria-invalid", "true" );
         else
            field.removeAttribute( "aria-invalid" );
      }
   } );
}

// NOTE: Each part's problem said under it, and the first focused - true when there are none; null clears them.
function show_room_problems( problems )
{
   var first = null;

   c_room_dialog_parts.forEach( function( part )
   {
      var said = problems ? ( problems[ part.key ] || "" ) : "";

      room_dialog_problem( part.key, said );

      if( said && ( first === null ) )
         first = document.getElementById( part.field );
   } );

   if( first !== null )
      first.focus( );

   return first === null;
}

// NOTE: Choosing people is needed to invite or to message someone, and a choice in creating a room - marked so.
function room_dialog_people_needed( needed )
{
   document.getElementById( "room_dialog_people_needed" ).hidden = !needed;
   document.getElementById( "room_dialog_people_optional" ).hidden = needed;
}

function do_close_room_dialog( )
{
   if( g_invite_picker !== null )
      g_invite_picker.close( null );

   document.getElementById( "room_dialog" ).hidden = true;
}

async function do_submit_room_dialog( )
{
   if( g_dialog_mode === "dm" )
      return submit_new_message( );

   // NOTE: Invite has no name field, so it is handled before the name is validated.
   if( g_dialog_mode === "invite" )
      return submit_invite( );

   var name = document.getElementById( "room_dialog_name" ).value.trim( );

   if( !show_room_problems( room_dialog_problems( g_dialog_mode, name, 0 ) ) )
      return;

   // NOTE: Renaming moved to PATCH (a PUT until 2026-12-08) with a "name" option. The POST form still works but is
   // expected to be withdrawn.
   if( g_dialog_mode === "rename" )
   {
      ciyam.error = "";

      var answered = false;

      // NOTE: Through the queue like every other request (ISS-005).
      await serialised( function( )
      {
         return ciyam.update_message_room( g_room, "name=" + name, function( response )
         {
            answered = true;

            if( is_error_response( response ) )
               set_error( "room_dialog_error", error_text( response ) );
            else
            {
               do_close_room_dialog( );

               g_room_name = name;

               document.getElementById( "thread_name" ).textContent = name;

               load_rooms( );
            }
         } );
      } );

      if( ciyam.error !== "" )
         set_error( "room_dialog_error", ciyam.error );
      else if( !answered )
         set_error( "room_dialog_error", "The node didn't answer - check whether the room was renamed, then try again." );

      return;
   }

   var options = "";

   {
      var checks = document.querySelectorAll( "#room_dialog_invitees .chat-invitee-check" );

      var invitees = [ ];

      for( var i = 0; i < checks.length; i++ )
      {
         if( checks[ i ].checked )
            invitees.push( checks[ i ].value );
      }

      // NOTE: Only as many as the node takes at once - any more once it is made ("invite_groups( )").
      options = ( invitees.length > 0 ) ? ( "for=" + invitees_option( invite_groups( invitees )[ 0 ], "0" ) + ";text=" + name )
       : ( "text=" + name );
   }

   // NOTE: Only a create gets here - the other modes are sent above. Not pressed again while it is asked for.
   var submit = document.getElementById( "room_dialog_submit" );

   submit.disabled = true;

   var made = await ask_for_room( name, options );

   submit.disabled = false;

   if( made.problem !== "" )
   {
      set_error( "room_dialog_error", made.problem );

      return;
   }

   do_close_room_dialog( );

   // NOTE: Opened once the create has answered - then keyed, the key sent to those invited (2026-10-28), which queues its own.
   var room = await open_new_room( made.created );

   if( room === "" )
      return;

   var missed = await invite_missed( room, invitees, made.uninvited );

   await chat_key_new_room( room, invitees );

   if( missed !== "" )
      show_alert( missed, "is-error" );
}

// NOTE: People invited to a room, a group at a time ("invite_groups( )") - { told, problem, gone }: those invited; the node's refusal, or "";
// and whether the user signed out meanwhile. Nobody after a refusal is asked for. For a room just made ("is_new"), those refused as invited
// already were told as it was made - they are only taken as invited once they have been (2026-12-31).
async function invite_all( room, names, start, is_new )
{
   var groups = invite_groups( names );
   var session = ciyam.sessid;
   var asked = { told: [ ], problem: "", gone: false };

   for( var i = 0; ( i < groups.length ) && ( asked.problem === "" ) && !asked.gone; i++ )
   {
      var answer = String( await serialised( function( )
      {
         return answer_of( function( take ) { return ciyam.update_message_room( room, "for=" + invitees_option( groups[ i ], start ), take ); } );
      } ) );

      if( !is_error_response( answer ) || ( is_new && is_already_invited( answer ) ) )
         asked.told = asked.told.concat( groups[ i ] );
      else
         asked.problem = answer;

      asked.gone = g_signing_out || ( ciyam.sessid !== session );
   }

   return asked;
}

// NOTE: Those not invited as the room was made invited now - all, if the node was too busy to invite any ("uninvited"), or those past the
// first group - and what to say if any still weren't, or "".
async function invite_missed( room, invitees, uninvited )
{
   var invited = await invite_all( room, uninvited ? invitees : invitees.slice( c_invited_at_once ), "0", true );

   if( ( invited.problem === "" ) || invited.gone )
      return "";

   var no_one = uninvited && ( invited.told.length === 0 );

   return "The room was made, but " + ( no_one ? "no one was" : "not everyone was" ) + " invited - invite " + ( no_one ? "them" : "the rest" )
    + " from the menu by its name.";
}

// NOTE: A moment before a request the node was too busy for is tried again - false once it has been tried enough, or if the user has signed
// out, or in again, meanwhile.
async function wait_to_retry( tried )
{
   var session = ciyam.sessid;

   if( tried >= c_busy_retry_ms.length )
      return false;

   await new Promise( function( done ) { window.setTimeout( done, c_busy_retry_ms[ tried ] ); } );

   return !g_signing_out && ( ciyam.sessid !== "" ) && ( ciyam.sessid === session );
}

// NOTE: The rooms as the node lists them now, or null where it doesn't say.
async function listed_rooms( )
{
   var listing = "";

   for( var i = 0; i <= c_busy_retry_ms.length; i++ )
   {
      listing = String( await serialised( function( )
      {
         return answer_of( function( take ) { return ciyam.fetch_messages( c_lobby_room, "", take ); } );
      } ) );

      if( !is_busy_refusal( listing ) || !await wait_to_retry( i ) )
         break;
   }

   return is_error_response( listing ) ? null : parse_fetch_response( listing ).rooms;
}

// NOTE: A room's close time set - the node's answer, "" where only the telling of it was refused, which the rooms say. Never to be set to the
// same again on a guess, as the node takes that as opening the room (found by review, 2026-12-30).
async function set_close_time( room, closes )
{
   var answer = String( await serialised( function( )
   {
      return answer_of( function( take ) { return ciyam.update_message_room( room, "closes=" + closes, take ); } );
   } ) );

   if( is_irc_lock_refusal( answer ) )
   {
      var rooms = await listed_rooms( );

      if( rooms === null )
         answer = "Error: The node is busy, so it isn't known if the close time was set - look before setting it again.";
      else if( rooms.some( function( entry ) { return ( entry.room === room ) && ( entry.closes === closes ); } ) )
         answer = "";
   }

   return answer;
}

const c_room_unopened_text = "The room was made, but the node was too busy to open it. Its name is taken now - use another.";

// NOTE: A room asked for - { created, uninvited, problem }, "created" as the node answers it. Refused as the node was busy (2026-12-29),
// either nothing was done or only what follows - it being joined, or people invited. One joined is among the rooms; one only made is not, nor
// can it be opened, as the node doesn't say its number (found by review, 2026-12-30) - so that is said, and it isn't asked for again.
async function ask_for_room( name, options )
{
   var known = g_rooms.map( function( entry ) { return entry.room; } );
   var asked = { created: "", uninvited: false, problem: "" };

   for( var i = 0; i <= c_busy_retry_ms.length; i++ )
   {
      // NOTE: Through the queue like every other request (ISS-005).
      var response = String( await serialised( function( )
      {
         return answer_of( function( take ) { return ciyam.create_message( c_lobby_room, options, take ); } );
      } ) );

      if( !is_error_response( response ) )
      {
         asked.created = response.split( "\n" )[ 0 ];
         asked.uninvited = ( error_after_first_line( response ) !== "" );
         asked.problem = "";

         break;
      }

      asked.problem = ( response === c_no_answer_error ) ? "The node didn't answer - check whether the room was made, then try again."
       : error_text( response );

      if( ( i > 0 ) && is_room_name_taken( response ) )
         asked.problem = c_room_unopened_text;

      if( !is_busy_refusal( response ) )
         break;

      asked.problem = "The node is busy - check whether the room was made, then try again.";

      var rooms = await listed_rooms( );

      if( rooms === null )
         break;

      var found = rooms.filter( function( entry )
      {
         return ( entry.name === name ) && ( known.indexOf( entry.room ) < 0 );
      } );

      if( found.length > 0 )
      {
         asked.created = found[ 0 ].room + "-";
         asked.uninvited = true;
         asked.problem = "";

         break;
      }

      if( !is_room_refused_busy( response ) && !is_irc_lock_refusal( response ) )
      {
         asked.problem = c_room_unopened_text;

         break;
      }

      asked.problem = "The node was busy, so the room wasn't made - wait a moment, then try again.";

      if( !await wait_to_retry( i ) )
         break;
   }

   return asked;
}

// NOTE: Switches to the room just created, so the user ends up in it rather than having
// to find it in the rail. The create response is "<room>-<join token>" in text format.
//
// There is deliberately no "room created" dialog any more. It showed the token and a QR
// code and said anyone holding it could enter - but tokens are now derived per user, so
// that token was the owner's own and should never have been shared. Invitations are how
// people get in. Removed as suggested, 2026-09-24.
async function open_new_room( response )
{
   var value = String( response ).trim( );

   // NOTE: ":" and a space before it since the server's three-character prefixes (2026-11-05).
   value = value.replace( /^:\s*/, "" );

   var pos = value.indexOf( "-" );

   if( pos < 0 )
      return "";

   var room = value.substring( 0, pos );
   var token = value.substring( pos + 1 );

   // NOTE: The rail has to know about the room before it can be shown as selected.
   await load_rooms( );

   select_room( room, token );

   return room;
}

// ====================================================================
// Messages
// ====================================================================

// NOTE: "again" - the room read whole again to see what changed in it ("poll( )"): drawn in place, nothing notified.
// NOTE: Resolves to how it went - "read", "refused", "timeout", or "" for no answer. "unsaid" to leave a refusal to a read that follows.
function load_messages( options, replace, again, unsaid )
{
   if( g_room === "" )
      return Promise.resolve( "" );

   // NOTE: Captured so a response arriving after the user has moved on is discarded
   // rather than written into whatever room is now open.
   var asked_for = g_room;

   // NOTE: "extra=ENTIRE" puts each member's read point on the member line - the read markers - and the room key id they hold
   // ("chat_key_ids_read( )", 2026-11-11); "extra=ENHANCED" is that with their display names (2026-12-21).
   //
   // NOTE: Out of sight - another app over it, or in a call's own tab with its conversation closed - not marked read.
   if( chat_unseen( ) )
      options = unread_options( options );

   var asked = ( options ? options + ";" : "" ) + "extra=ENHANCED";
   var answer = "";

   return serialised( function( )
   {
      return ciyam.fetch_messages( asked_for, asked, function( response )
      {
         answer = is_timeout_response( response ) ? "timeout" : ( is_error_response( response ) ? "refused" : "read" );

         if( unsaid && ( answer === "refused" ) )
            return;

         // NOTE: Who is typing - from this read's members, asked with "extra=ENTIRE" (2026-12-14).
         var typing = ( asked_for === g_room ) ? typing_members( response ) : null;

         if( typing !== null )
            g_typing_members = typing;

         // NOTE: Each member's display name, or none, as this read says it - before its messages are drawn with them.
         if( typing !== null )
            chat_displays_note( typing );

         on_messages_response( response, asked_for, replace, again );
      } );
   } ).then( function( ) { return answer; } );
}

// NOTE: The display names of a read's members (asked with "extra=ENHANCED", 2026-12-21) - the names shown drawn again if any changed.
function chat_displays_note( members )
{
   var changed = false;

   members.forEach( function( member )
   {
      if( displays_note( member.name, member.display || "" ) )
         changed = true;
   } );

   if( changed )
      chat_displays_changed( );
}

// NOTE: As display names change - each name drawn by "person_set( )", and the lists and titles made of them.
function chat_displays_changed( )
{
   displays_repaint( );
   draw_replies( );

   render_rooms( false );
   render_members( true );

   if( g_room !== "" )
   {
      show_thread_title( );
      show_encryption( );
      chat_render_room_key( );
   }

   var invite = find_invitation( g_selected_invite );

   if( invite !== null )
      show_invitation_text( invite );
}

// NOTE: The display names of everyone in the rail's direct messages, of each room's owner, and of whoever invites, asked of the node now
// and then ("displays_load( )").
function chat_displays_ask( )
{
   var names = [ ];

   g_rooms.concat( g_invitations ).forEach( function( entry )
   {
      var dm = parse_dm_name( entry.name );

      if( dm !== null )
         names = names.concat( dm.people.filter( function( person ) { return person !== ciyam.username; } ) );
      else if( entry.owner && ( names.indexOf( entry.owner ) < 0 ) )
         names.push( entry.owner );

      if( entry.inviter && ( names.indexOf( entry.inviter ) < 0 ) )
         names.push( entry.inviter );
   } );

   displays_load( names, chat_displays_changed, chat_displays_send );
}

// NOTE: Asked in turn with the chat's other requests ("serialised( )") - found by "sign_out_poll" (2026-12-22): asked as the rooms' read
// answered, it went alongside a sign out begun meanwhile. Not asked at all once the session is going, or gone.
function chat_displays_send( url )
{
   var session = ciyam.sessid;
   var text = "";

   return serialised( function( )
   {
      if( g_signing_out || ( ciyam.sessid !== session ) )
         return null;

      return ciyam.fetch( url, "GET", function( response ) { text = String( response || "" ); } );
   } ).then( function( ) { return text; }, function( ) { return ""; } );
}

// NOTE: "posted" - the answer to a post, which carries only the message posted: drawn, but the start point not moved past it, or
// another's said just before would never be read (2026-12-12).
function on_messages_response( response, asked_for, replace, again, posted )
{
   {
      var result = parse_fetch_response( response );

      if( again )
         g_whole_read_wait = is_timeout_response( response ) ? Math.min( g_whole_read_wait * 2, c_whole_read_longest_ms ) : c_whole_read_every_ms;

      // NOTE: The first room's messages are what the loading state was waiting for -
      // including when they fail, so an error is shown rather than a spinner forever.
      if( g_first_load && replace )
         end_first_load( );

      g_last_poll = Date.now( );

      var joining = replace && ( asked_for === g_joining );

      if( joining )
         g_joining = "";

      // NOTE: A time-out has its own notice, from 'note_timeout'. Not said for a room left meanwhile (found by review, 2026-11-13).
      if( result.error !== "" )
      {
         if( joining && !is_timeout_response( response ) && ( asked_for === g_room ) )
            join_refused( asked_for, is_busy_refusal( response ) );
         else if( !is_timeout_response( response ) && ( asked_for === g_room ) && !busy_passed_over( response, replace ) )
            show_alert( result.error, "is-error", true );

         return;
      }

      // NOTE: Defensive - room rows mean this is an entrance listing, not ours.
      if( result.rooms.length > 0 )
         return;

      clear_loading_alert( );

      // NOTE: The user changed room while this was in flight.
      if( asked_for !== g_room )
         return;

      // NOTE: Sent, but the node was too busy to say what is new ("watch_timeouts( )") - the next poll does.
      if( !replace && ( response === "" ) )
         return;

      var was_dm = room_is_dm( );

      g_members = apply_presence( result.members );

      render_members( );

      // NOTE: Whether this is a direct message depends on its members too - the title follows
      // them, and the message box when that changes. The posting rules go back on after, as
      // redrawing the message box resets its placeholder.
      show_thread_title( );

      if( room_is_dm( ) !== was_dm )
      {
         render_composer( );
         apply_posting_rules( );
      }

      var anchor = null;

      if( replace )
      {
         anchor = list_anchor( document.getElementById( "message_list" ) );

         document.getElementById( "message_list" ).textContent = "";
      }

      append_messages( result.messages );

      if( replace || again )
         g_last_whole_read = Date.now( );

      // NOTE: Only what a poll brings - not a room's first read. A read whole again too: one that came since the poll just before
      // is in it, and only what is after the start point is told of ("messages_notification( )") - found by review.
      if( !replace )
         notify_messages( result.messages );

      // NOTE: New ones once those sealed have been opened - a call's own messages are not counted.
      if( replace )
         tray_count_send( true );
      else
         window.setTimeout( tray_count_send, 500 );

      apply_pinned( result.pinned );

      // NOTE: After the pinned are known, which never expire.
      drop_expired_rows( );

      // NOTE: Admin sees the Admin room as a room, so their invitations come from here
      // rather than from a background read.
      if( is_reserved_room( asked_for ) )
      {
         // NOTE: Merged, not added to - every read brings the room's pinned back again (found by review).
         g_invite_messages = replace ? result.messages : merge_new_messages( g_invite_messages, result.messages );

         g_invitations_known = true;

         refresh_invitations( );
      }

      if( !posted )
         g_start_point = later_start_point( g_start_point, next_start_point( result.messages ) );

      render_seen_markers( );

      update_thread_meta( );

      note_dm_joins( asked_for, result.messages, result.members );

      // NOTE: Whether a member without the key can post here depends on what is in it ("chat_member_keyless( )").
      show_encryption_action( );

      // NOTE: Its key looked for in the room, if it has none here ("chat_look_for_owner_key( )") - or, in the owner's own room,
      // passed to each member not given it yet, and again as someone joins ("chat_owner_send_keys( )").
      if( replace )
         chat_look_for_owner_key( );
      else if( result.messages.some( function( message ) { return ( message.kind === c_kind_system ) && message.event
       && ( message.event.verb === "joined" ); } ) )
         chat_owner_send_keys( );

      chat_key_ids_read( asked_for );

      restore_list_anchor( document.getElementById( "message_list" ), anchor );

      if( replace )
      {
         look_for_expired( result.messages );

         call_tab_chat_note( false );
      }
   }
}

// NOTE: Whether the list is being read at its end, and where it was last scrolled to, how tall what is in it was ("list_keep_end( )").
var g_list_at_end = true;
var g_list_top = 0;
var g_list_tall = 0;

// NOTE: A list at its last message stays there as what is in it, or its own box, changes size (2026-12-24: a room opened again was left in
// the middle, as its pictures came in and its encrypted messages were opened after it had gone to the end). Until scrolled up - lower than it
// was with what is in it as tall as it was, as a picture's box shrinks for a moment as the picture is put in it.
function list_keep_end( )
{
   var list = document.getElementById( "message_list" );

   var noted = function( )
   {
      g_list_top = list.scrollTop;
      g_list_tall = list.scrollHeight;
   };

   list.addEventListener( "scroll", function( )
   {
      if( list.scrollTop + list.clientHeight >= list.scrollHeight - 40 )
         g_list_at_end = true;
      else if( ( list.scrollTop < g_list_top - 1 ) && ( list.scrollHeight === g_list_tall ) )
         g_list_at_end = false;

      noted( );
   }, { passive: true } );

   if( typeof ResizeObserver !== "function" )
      return;

   var sizes = new ResizeObserver( function( )
   {
      if( g_list_at_end )
         list.scrollTop = list.scrollHeight;

      noted( );
   } );

   sizes.observe( list );

   new MutationObserver( function( changes )
   {
      changes.forEach( function( change )
      {
         change.removedNodes.forEach( function( node )
         {
            if( ( node.nodeType === 1 ) && ( node.parentNode !== list ) )
               sizes.unobserve( node );
         } );

         change.addedNodes.forEach( function( node )
         {
            if( ( node.nodeType === 1 ) && ( node.parentNode === list ) )
               sizes.observe( node );
         } );
      } );
   } ).observe( list, { childList: true } );
}

// NOTE: A phone's keyboard comes up over the page, which the browser slides up for the message box to be seen - the room's name off the top, and
// on an iPhone its messages with it (2026-12-31). The chat is put in what is left above the keyboard instead.
function keyboard_follow( )
{
   var seen = window.visualViewport;

   if( !seen )
      return;

   var view = document.getElementById( "chat_view" );
   var was = false;

   var follow = function( )
   {
      // NOTE: Begun by the message box, and then until the keyboard has gone - not as the box is left, which moved what was being tapped.
      var typing = was || document.getElementById( "composer" ).contains( document.activeElement );
      var fit = !typing ? null : keyboard_fit( document.documentElement.clientHeight, { top: seen.offsetTop, height: seen.height, scale: seen.scale } );

      view.classList.toggle( "is-over-keyboard", fit !== null );

      view.style.top = ( fit !== null ) ? ( fit.top + "px" ) : "";
      view.style.height = ( fit !== null ) ? ( fit.height + "px" ) : "";
      view.style.setProperty( "--chat-seen-height", ( fit !== null ) ? ( fit.height + "px" ) : "" );

      // NOTE: Once, as it comes up - back to the top of the page, if the browser lets it, or "top" keeps the chat where it is seen.
      if( ( fit !== null ) && !was )
         window.scrollTo( 0, 0 );

      was = ( fit !== null );
   };

   seen.addEventListener( "resize", follow );
   seen.addEventListener( "scroll", follow );

   // NOTE: From one box to another the keyboard stays, and nothing changes size.
   document.addEventListener( "focusin", follow );
}

// NOTE: Where the reader is in the list - the first row in view and how far down it starts - so a room read whole again
// (after deleting, editing or undoing) leaves them there rather than at the end (2026-12-15). Null at the end, which a read
// keeps; an emptied list (another room) is at the end, so a new room still opens at its last message.
function list_anchor( list )
{
   if( list.scrollTop + list.clientHeight >= list.scrollHeight - 40 )
      return null;

   var top = list.getBoundingClientRect( ).top;
   var rows = list.querySelectorAll( ":scope > [data-unique]" );

   for( var i = 0; i < rows.length; i++ )
   {
      var box = rows[ i ].getBoundingClientRect( );

      if( box.bottom > top )
         return { unique: rows[ i ].dataset.unique, offset: box.top - top, scroll: list.scrollTop };
   }

   return { unique: "", offset: 0, scroll: list.scrollTop };
}

// NOTE: That row put back where it was; if it has gone, the same distance down.
function restore_list_anchor( list, anchor )
{
   if( anchor === null )
      return;

   var row = ( anchor.unique !== "" ) ? list.querySelector( ":scope > [data-unique=\"" + anchor.unique + "\"]" ) : null;

   if( row !== null )
      list.scrollTop += ( row.getBoundingClientRect( ).top - list.getBoundingClientRect( ).top ) - anchor.offset;
   else
      list.scrollTop = anchor.scroll;
}

// NOTE: "Seen by" at the end of the last row each other member has read, from their read points ("seen_by( )" in
// "chat_parse.js") - their initials, the first three and how many more (2026-10-28: a line of its own between messages was
// clutter); the names said for a screen reader and on hover. A row folded into a run of notices gives its mark to the run's line.
// Redrawn on every read of the room, as read points only move forward and a mark moves down with them. The initials are drawn
// from the marks' attributes, so a row's text is still only what was said.
function render_seen_markers( )
{
   var list = document.getElementById( "message_list" );

   var was_at_end = ( list.scrollTop + list.clientHeight >= list.scrollHeight - 40 );

   list.querySelectorAll( ".chat-seen" ).forEach( function( marker ) { marker.remove( ); } );

   // NOTE: The list's own rows only - an own message's Edit button carries its unique too, and
   // counting it put a second marker under every message the user had sent.
   var rows = Array.from( list.querySelectorAll( ":scope > [data-unique]" ) );

   var marks = seen_by( rows.map( function( row ) { return row.dataset.unique; } ), g_members, ciyam.username );

   var targets = [ ];

   rows.forEach( function( row )
   {
      var names = marks[ row.dataset.unique ];

      if( !names )
         return;

      var target = row;

      // NOTE: Read up to a deleted message, which isn't shown - marked on the last row shown before it (2026-12-01). Or up to one of a call's
      // own, hidden as it is drawn (2026-12-30: whoever had read up to the end of a call had no mark at all).
      while( ( target.hidden || target.classList.contains( "is-deleted" ) || target.classList.contains( "chat-day" ) ) && target.previousElementSibling )
         target = target.previousElementSibling;

      while( target.classList.contains( "is-folded" ) && target.previousElementSibling )
      {
         target = target.previousElementSibling;

         if( target.classList.contains( "chat-notice-run" ) )
            break;
      }

      var held = targets.filter( function( pair ) { return pair.target === target; } )[ 0 ];

      if( held )
         held.names = held.names.concat( names );
      else
         targets.push( { target: target, names: names.slice( ) } );
   } );

   targets.forEach( function( pair )
   {
      // NOTE: Said by their display names (2026-12-21), each coloured by their username as their messages are.
      var names = pair.names.sort( );
      var chips = seen_chips( names, 3 );
      var label = seen_chips( names.map( function( name ) { return person_name( name, g_displays ); } ), 3 ).label;

      var marker = document.createElement( "span" );

      marker.className = "chat-seen";
      marker.setAttribute( "role", "img" );
      marker.setAttribute( "aria-label", label );
      marker.title = label + " - read up to here";

      chips.shown.forEach( function( name )
      {
         var chip = document.createElement( "span" );

         chip.className = "chat-seen-chip";
         chip.dataset.initial = user_initial( person_name( name, g_displays ) );
         chip.style.background = "var(--color-sender-" + sender_colour_index( name ) + ")";

         marker.appendChild( chip );
      } );

      if( chips.more > 0 )
      {
         var more = document.createElement( "span" );

         more.className = "chat-seen-more";
         more.dataset.more = "+" + chips.more;

         marker.appendChild( more );
      }

      pair.target.appendChild( marker );
   } );

   if( was_at_end )
      list.scrollTop = list.scrollHeight;
}

// ---- A quieter conversation (2026-10-28: centred notices among left-aligned messages, every message with its own time and
// name, "Seen by" lines between them - cluttered)

// NOTE: The notices folded into a run, by what happened - a join or a leaving.
const c_notice_run_verbs = [ "joined", "remove" ];

// NOTE: An icon for each kind of notice - stroked, as the rest of the chat's are.
const c_notice_icons = {
   joined: "M10 17l5-5-5-5M15 12H3M15 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4",
   remove: "M14 17l5-5-5-5M19 12H7M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4",
   create: "M12 5v14M5 12h14",
   invite: "M4 6h16v12H4zM4 7l8 6 8-6",
   issued: "M4 6h16v12H4zM4 7l8 6 8-6"
};

const c_notice_icon_other = "M12 8v5M12 16h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18";

// NOTE: The runs opened by Show all, by the unique of their first notice.
var g_notice_runs_open = { };

// NOTE: Drawn again over the whole list after each read: a person's messages close together show the name and time once
// ("continues_run( )"), and two or more joins (or leavings) one after another are one line ("notice_run( )"), the rows themselves
// folded away under it - so each is still known by its unique, and Show all opens them.
function regroup_thread( )
{
   var list = document.getElementById( "message_list" );

   list.querySelectorAll( ":scope > .chat-notice-run" ).forEach( function( run ) { run.remove( ); } );

   var run = [ ];
   var prev = null;

   var close_run = function( )
   {
      if( run.length >= 2 )
         draw_notice_run( list, run );
      else
         run.forEach( function( row ) { row.classList.remove( "is-folded" ); } );

      run = [ ];
   };

   Array.prototype.slice.call( list.children ).forEach( function( row )
   {
      // NOTE: A deleted message isn't shown (2026-12-01), so it neither starts a run nor breaks one - the next of the same
      // person's keeps its name if the first was deleted. One just deleted is, saying so ("fold_deleted( )"), so it is counted
      // until then (2026-12-12: skipped, the message after it took the run of the one before and read as the deleted one's).
      if( is_hidden_deleted( row ) )
         return;

      var foldable = row.classList.contains( "chat-notice" ) && ( c_notice_run_verbs.indexOf( row.dataset.verb ) >= 0 );

      if( !foldable || ( ( run.length > 0 ) && ( ( run[ 0 ].dataset.verb !== row.dataset.verb ) || ( run[ 0 ].dataset.day !== row.dataset.day ) ) ) )
         close_run( );

      if( foldable )
         run.push( row );

      if( row.classList.contains( "chat-message" ) )
      {
         row.classList.toggle( "is-continued", ( prev !== null ) && prev.classList.contains( "chat-message" )
          && ( prev.dataset.day === row.dataset.day )
          && continues_run( prev.dataset.sender || "", prev.dataset.unique || "", row.dataset.sender || "", row.dataset.unique || "" ) );

         // NOTE: A run's private messages to the same people say who they are to once, on the first (2026-12-01).
         row.classList.toggle( "is-private-continued", row.classList.contains( "is-continued" ) && row.classList.contains( "is-private" )
          && prev.classList.contains( "is-private" ) && ( prev.querySelector( ".chat-private-label" ).textContent
          === row.querySelector( ".chat-private-label" ).textContent ) );
      }

      prev = row;
   } );

   close_run( );

   fold_poll_notices( list );

   // NOTE: More than one poll (2026-12-03: one after another in a room) - each drawn again once all are, so only the newest takes votes.
   if( list.querySelectorAll( ":scope > .chat-message.is-poll" ).length > 1 )
      redraw_polls( );

   band_notices( list );

   hide_empty_days( list );
}

// NOTE: A day whose messages were all deleted has nothing left to show - its divider goes with them (2026-12-01).
function hide_empty_days( list )
{
   var divider = null;
   var shown = false;

   var close_day = function( )
   {
      if( divider !== null )
         divider.hidden = !shown;
   };

   Array.prototype.slice.call( list.children ).forEach( function( row )
   {
      if( row.classList.contains( "chat-day" ) )
      {
         close_day( );

         divider = row;
         shown = false;
      }
      else if( !is_hidden_deleted( row ) && !row.classList.contains( "chat-seen" ) )
         shown = true;
   } );

   close_day( );
}

// NOTE: A poll started - the room's close, then reactions only, one after the other from its owner (the server's order, "do_start_poll( )")
// - said as one line, "started a poll - voting closes ..." ("poll_start_notice( )"), the close's own row folded away.
function fold_poll_notices( list )
{
   var rows = Array.prototype.slice.call( list.querySelectorAll( ":scope > .chat-notice" ) );

   rows.forEach( function( row, n )
   {
      var before = ( n > 0 ) ? rows[ n - 1 ] : null;

      // NOTE: A poll's room opened again for another (2026-12-03) - then set to take posts, for the poll - said as one.
      if( ( row.dataset.verb === "allows" ) && /^set to ANY/i.test( row.dataset.detail || "" ) && ( before !== null )
       && ( before.dataset.reopen === "1" ) && ( before.dataset.sender === row.dataset.sender ) )
      {
         row.classList.add( "is-folded" );
         before.querySelector( ".chat-notice-verb" ).textContent = "opened the room again for a new poll";

         return;
      }

      if( ( row.dataset.verb !== "allows" ) || !/^set to REACT/i.test( row.dataset.detail || "" ) || ( before === null )
       || ( before.dataset.verb !== "closes" ) || ( before.dataset.sender !== row.dataset.sender ) )
         return;

      var said = poll_start_notice( before.dataset.detail );

      if( said === "" )
         return;

      before.classList.add( "is-folded" );
      row.querySelector( ".chat-notice-verb" ).textContent = said;
   } );
}

// NOTE: Each block of notices one after another is drawn on a light band, so what happened in the room sits apart from the
// conversation (2026-10-28) - the first and last rows drawn round its ends; a folded row is not drawn, so is none of it.
function band_notices( list )
{
   var block = [ ];

   var close_block = function( )
   {
      block.forEach( function( row, n )
      {
         row.classList.add( "is-band" );
         row.classList.toggle( "is-band-first", n === 0 );
         row.classList.toggle( "is-band-last", n === block.length - 1 );
      } );

      block = [ ];
   };

   Array.prototype.slice.call( list.children ).forEach( function( row )
   {
      row.classList.remove( "is-band", "is-band-first", "is-band-last" );

      if( row.classList.contains( "is-folded" ) )
         return;

      if( row.classList.contains( "chat-notice" ) || row.classList.contains( "chat-notice-run" ) )
         block.push( row );
      else
         close_block( );
   } );

   close_block( );
}

function draw_notice_run( list, rows )
{
   var key = rows[ 0 ].dataset.unique || "";
   var open = !!g_notice_runs_open[ key ];

   var said = notice_run( rows.map( function( row ) { return row.dataset.sender || ""; } ),
    rows[ 0 ].querySelector( ".chat-notice-verb" ).textContent, 3 );

   var node = document.getElementById( "tpl_notice_run" ).content.cloneNode( true ).querySelector( ".chat-notice-run" );

   node.dataset.day = rows[ 0 ].dataset.day || "";

   var first = rows[ 0 ].querySelector( ".chat-notice-time" );
   var time = node.querySelector( ".chat-notice-time" );

   time.textContent = first.textContent;
   time.title = first.title;

   node.querySelector( ".chat-notice-icon path" ).setAttribute( "d", c_notice_icons[ rows[ 0 ].dataset.verb ] || c_notice_icon_other );

   var names = node.querySelector( ".chat-notice-names" );

   said.shown.forEach( function( name, n )
   {
      if( n > 0 )
         names.appendChild( document.createTextNode( ( ( n === said.shown.length - 1 ) && ( said.others === 0 ) ) ? " and " : ", " ) );

      var who = document.createElement( "b" );

      who.className = "chat-notice-who";
      who.textContent = name;

      names.appendChild( who );
   } );

   names.appendChild( document.createTextNode( ( said.others > 0 ) ? " and " + said.others + ( ( said.others === 1 ) ? " other " : " others " ) : " " ) );

   var verb = document.createElement( "span" );

   verb.className = "chat-notice-verb";
   verb.textContent = rows[ 0 ].querySelector( ".chat-notice-verb" ).textContent;

   names.appendChild( verb );

   var toggle = node.querySelector( ".chat-notice-run-toggle" );

   toggle.hidden = ( said.others === 0 );
   toggle.textContent = open ? "Hide" : "Show all";
   toggle.setAttribute( "aria-expanded", open ? "true" : "false" );

   toggle.addEventListener( "click", function( )
   {
      g_notice_runs_open[ key ] = !open;

      regroup_thread( );
      render_seen_markers( );

      var again = document.querySelector( "#message_list > .chat-notice-run[data-first=\"" + key + "\"] .chat-notice-run-toggle" );

      if( again !== null )
         again.focus( );
   } );

   node.dataset.first = key;

   rows.forEach( function( row ) { row.classList.toggle( "is-folded", !open ); } );

   list.insertBefore( node, rows[ 0 ] );
}

// NOTE: Every row carries its day, so the last one in the list says which day the list
// has reached. That works for a full redraw and for polling appending a handful of new
// rows, without having to keep the day in a variable that the two paths could disagree
// about.
//
// NOTE: Those shown though expired have a day of their own ("row_day( )"), so their line says so and the next message's says its day.
function build_day_divider( unique )
{
   var node = document.getElementById( "tpl_day" ).content.cloneNode( true );

   set_text( node.querySelector( ".chat-day-label" ), day_line( unique, g_expired_shown.indexOf( unique ) >= 0 ) );

   return node;
}

function row_day( unique )
{
   return ( ( g_expired_shown.indexOf( unique ) >= 0 ) ? "expired " : "" ) + day_key( unique );
}

function last_rendered_day( list )
{
   var last = list.lastElementChild;

   return ( last === null ) ? "" : ( last.dataset.day || "" );
}

// NOTE: Sending returns the new message, and a poll already in flight was issued with an
// earlier "from" - so it returns that same message and it gets appended twice. Rather
// than trying to order the two, appending is made idempotent: a unique already on screen
// is skipped. The DOM is asked directly so this cannot drift out of step with a separate
// record of what has been drawn. Reported by 2026-09-23.
function already_rendered( list, unique )
{
   if( !unique )
      return false;

   return ( list.querySelector( "[data-unique=\"" + unique + "\"]" ) !== null );
}

// NOTE: One past the latest message drawn - everything drawn was said before a message about to be sent.
function drawn_start_point( )
{
   var rows = document.getElementById( "message_list" ).querySelectorAll( ":scope > [data-unique]" );

   return next_start_point( Array.prototype.map.call( rows, function( row ) { return { unique: row.dataset.unique }; } ) );
}

// NOTE: The first row drawn that was said after this unique, or null - looked for from the end, where a new one almost always goes.
function later_rendered( list, unique )
{
   if( !unique )
      return null;

   var rows = list.querySelectorAll( ":scope > [data-unique]" );

   var later = null;

   for( var i = rows.length - 1; ( i >= 0 ) && ( rows[ i ].dataset.unique > unique ); i-- )
      later = rows[ i ];

   return later;
}

// NOTE: A row shown no longer - a copy of it folded to nothing where it was, then taken away (2026-12-01: a deleted message). The
// copy has no unique, so nothing finds it as the message; with reduced motion it simply goes.
function fold_away( row )
{
   if( window.matchMedia && window.matchMedia( "(prefers-reduced-motion: reduce)" ).matches )
      return;

   var copy = row.cloneNode( true );

   [ "unique", "sender", "day", "state" ].forEach( function( key ) { delete copy.dataset[ key ]; } );

   copy.classList.remove( "is-deleted" );
   copy.classList.add( "is-folding-away" );
   copy.setAttribute( "aria-hidden", "true" );
   copy.style.height = row.offsetHeight + "px";

   row.parentNode.insertBefore( copy, row );

   // NOTE: Its height set first, then nothing - drawn between the two, so it moves.
   copy.getBoundingClientRect( );

   copy.style.height = "0px";
   copy.style.paddingTop = "0px";
   copy.style.paddingBottom = "0px";
   copy.style.opacity = "0";

   var done = function( ) { copy.remove( ); };

   copy.addEventListener( "transitionend", done, { once: true } );
   window.setTimeout( done, 600 );
}

// NOTE: As long as your own deletion's Undo is offered ("c_undo_delete_ms").
const c_deleted_shown_ms = 8000;

// NOTE: "Message deleted" said, now folded away - unless the room was left, or it was drawn again meanwhile (an Undo).
function fold_deleted( row )
{
   if( !row.isConnected || !row.classList.contains( "is-just-deleted" ) )
      return;

   fold_away( row );

   row.classList.remove( "is-just-deleted" );

   regroup_thread( );
   draw_replies( );
}

// NOTE: A deleted message, no longer saying so - drawn as nothing, or the copy of it folding to nothing ("fold_away( )").
function is_hidden_deleted( row )
{
   return ( row.classList.contains( "is-deleted" ) && !row.classList.contains( "is-just-deleted" ) )
    || row.classList.contains( "is-folding-away" );
}

function append_messages( messages )
{
   var list = document.getElementById( "message_list" );

   var was_at_end = ( list.scrollTop + list.clientHeight >= list.scrollHeight - 40 );

   var added = 0;
   var changed = 0;

   for( var i = 0; i < messages.length; i++ )
   {
      var entry = messages[ i ];

      if( already_rendered( list, entry.unique ) )
      {
         // NOTE: A message read again comes as it is now - a pinned one with every read, every one when the room is read whole
         // ("poll( )"). Edited or deleted since, it is drawn again in its place; its reactions changed, only they are.
         var drawn = list.querySelector( ":scope > .chat-message[data-unique=\"" + entry.unique + "\"]" );

         if( ( drawn === null ) || ( entry.kind !== "chat" ) || ( drawn.dataset.sender !== entry.sender ) )
            continue;

         if( drawn.dataset.state !== message_state( entry ) )
         {
            var again = build_message( entry ).firstElementChild;

            again.dataset.day = drawn.dataset.day || "";
            again.dataset.unique = entry.unique;

            // NOTE: Deleted while shown - "Message deleted" in its place for a few seconds, then folded away (2026-12-01; said first
            // since 2026-12-07: gone at once, it wasn't clear what had happened).
            var just_deleted = ( entry.deleted && !drawn.classList.contains( "is-deleted" ) );

            if( just_deleted )
               again.classList.add( "is-just-deleted" );

            drawn.replaceWith( again );

            if( just_deleted )
               window.setTimeout( fold_deleted, c_deleted_shown_ms, again );

            ++changed;
         }
         else if( !g_react_in_flight && ( drawn.dataset.reactions !== JSON.stringify( entry.reactions || [ ] ) ) )
            draw_reactions( drawn, entry.reactions || [ ], can_react( entry, ciyam.username ) );

         continue;
      }

      ++added;

      var key = row_day( entry.unique );

      // NOTE: Said before something already drawn - read late, as a send's answer carries only the message sent (2026-12-12) - it goes
      // in its place, not at the end. Of an earlier day than that, at the end of its own day - its divider put in if none is drawn.
      var later = later_rendered( list, entry.unique );

      if( later !== null )
      {
         var anchor = later;

         if( ( key !== "" ) && ( later.dataset.day !== key ) )
         {
            while( anchor.previousElementSibling && !anchor.classList.contains( "chat-day" ) )
               anchor = anchor.previousElementSibling;

            var prior = anchor.previousElementSibling;

            while( ( prior !== null ) && !prior.dataset.day )
               prior = prior.previousElementSibling;

            if( ( prior === null ) || ( prior.dataset.day !== key ) )
            {
               var earlier_day = build_day_divider( entry.unique );

               earlier_day.querySelector( ".chat-day" ).dataset.day = key;

               list.insertBefore( earlier_day, anchor );
            }
         }

         var placed = ( entry.kind === "system" ) ? build_notice( entry ) : build_message( entry );

         placed.firstElementChild.dataset.day = ( key !== "" ) ? key : ( later.dataset.day || "" );
         placed.firstElementChild.dataset.unique = entry.unique;

         list.insertBefore( placed, anchor );

         continue;
      }

      // NOTE: A divider goes in whenever the day changes, including before the first row.
      // An entry with an unreadable unique has no day, so it simply joins whatever day is
      // current rather than forcing a blank divider.
      if( ( key !== "" ) && ( key !== last_rendered_day( list ) ) )
      {
         var divider = build_day_divider( entry.unique );

         divider.querySelector( ".chat-day" ).dataset.day = key;

         list.appendChild( divider );
      }

      var row = ( entry.kind === "system" ) ? build_notice( entry ) : build_message( entry );

      var element = row.firstElementChild;

      element.dataset.day = ( key !== "" ) ? key : last_rendered_day( list );

      if( entry.unique )
         element.dataset.unique = entry.unique;

      list.appendChild( row );
   }

   if( ( added > 0 ) || ( changed > 0 ) )
   {
      regroup_thread( );
      render_seen_markers( );
      draw_replies( );
   }

   if( was_at_end )
      list.scrollTop = list.scrollHeight;
}

function build_message( entry )
{
   var node = document.getElementById( "tpl_message" ).content.cloneNode( true );

   var row = node.querySelector( ".chat-message" );

   var time = row.querySelector( ".chat-message-time" );

   // NOTE: Hours and minutes (2026-10-28) - the seconds were noise.
   time.textContent = unique_to_time( entry.unique ).substring( 0, 5 );

   // NOTE: The row shows the time only - the divider above it carries the day. The full
   // stamp is on hover, for when a message is far from its divider.
   time.title = unique_to_full( entry.unique );

   // NOTE: Who sent it, for a run of one person's messages ("regroup_thread( )"); how it is drawn, to know when it has changed.
   row.dataset.sender = entry.sender || "";
   row.dataset.state = message_state( entry );

   var name = row.querySelector( ".chat-message-sender-name" );

   // NOTE: By their display name where they have one, their username its tip (2026-12-21).
   person_set( name, entry.sender || "" );
   name.style.color = "var(--color-sender-" + sender_colour_index( entry.sender ) + ")";

   var body = row.querySelector( ".chat-message-body" );

   // NOTE: Who sent it, before it is drawn - a room key is added by itself only from its room's owner ("chat_offer_room_key( )").
   body.dataset.sender = entry.sender || "";

   // NOTE: A private message's people too - one sealed for its two alone (a room key's note) is opened with their secret.
   body.dataset.private = entry.private ? "1" : "";
   body.dataset.recipients = ( entry.recipients || [ ] ).join( "," );
   body.dataset.pair = entry.pair || "";

   // NOTE: Colour and style drawn ("draw_formatted( )"); the text as stored kept, for the check after a time-out.
   if( entry.deleted )
      body.textContent = "Message deleted";
   else
      draw_message_text( body, entry.text, g_room );

   body.dataset.text = entry.text;

   if( chat_keyless_note_stale( body ) )
      row.hidden = true;

   // NOTE: Deleted - nothing left to edit, pin or delete (2026-10-15).
   row.classList.toggle( "is-deleted", !!entry.deleted );

   // NOTE: Deleted is an edit too, but says only that it was deleted (2026-10-15). "edited" alone says it - the "*"
   // after the name went (2026-10-16).
   if( entry.edited && !entry.deleted )
      row.querySelector( ".chat-edit-tag" ).hidden = false;

   if( entry.private )
   {
      var label = private_label( entry );

      var mark = row.querySelector( ".chat-private" );

      mark.hidden = false;
      mark.title = label.title;

      mark.querySelector( ".chat-private-label" ).textContent = label.text;

      row.classList.add( "is-private" );
   }

   row.classList.toggle( "is-own", ( entry.sender === ciyam.username ) );

   // NOTE: Encrypted and not open here - one with a file is opened by its sealed part (2026-12-31: drawn again, it lost its buttons).
   var sealed_file = attachment_of( entry.text );

   var unopened = ( message_prefix( entry.text ) === "X" )
    && ( chat_opened_text( ( sealed_file !== null ) ? sealed_file.sealed : entry.text ) === null );

   // NOTE: Reply (2026-12-31) - an encrypted one only once it is open here, as for edit; not to a call's line.
   if( can_reply( entry ) && !row.classList.contains( "is-call" ) )
   {
      var reply = row.querySelector( ".chat-message-reply" );

      reply.hidden = unopened;
      reply.dataset.sealed = ( message_prefix( entry.text ) === "X" ) ? "1" : "";
      reply.dataset.unique = entry.unique;

      reply.addEventListener( "click", function( event ) { begin_reply( event.currentTarget.dataset.unique ); } );
   }

   // NOTE: Private messages too, since 2026-09-28 - the edit says it is private
   // ("edit_for_value( )"), and the server keeps it so. An encrypted one too, edited as it reads ("begin_edit( )"); not one of a
   // kind the chat cannot read - an edit would send it as words. Nor one between two as a direct message is (2026-11-06).
   if( ( entry.sender === ciyam.username ) && !entry.deleted && !entry.pair
    && ( ( message_unreadable_label( entry.text ) === "" ) || ( message_prefix( entry.text ) === "X" ) ) )
   {
      var edit = row.querySelector( ".chat-message-edit" );

      // NOTE: An encrypted one only once it is open here - "chat_draw_opened( )" shows it then, and keeps it hidden if it cannot be;
      // in a room with no key it never is (found by "message_format.js", 2026-10-30).
      var sealed = ( message_prefix( entry.text ) === "X" );

      edit.hidden = unopened;
      edit.dataset.sealed = sealed ? "1" : "";
      edit.dataset.unique = entry.unique;
      edit.dataset.text = entry.text;
      edit.dataset.private = entry.private ? "1" : "";

      edit.addEventListener( "click", function( event )
      {
         var data = event.currentTarget.dataset;

         begin_edit( data.unique, data.text, data.private === "1" );
      } );
   }

   // NOTE: Pin or unpin - for the room's owner, any ordinary message, or one's own in a direct message ("can_pin( )"); said pin or
   // unpin by "mark_pinned_rows( )".
   if( can_pin( entry, ciyam.username, g_room_owner, g_room_name ) )
   {
      var pin = row.querySelector( ".chat-message-pin" );

      pin.hidden = false;
      pin.dataset.unique = entry.unique;

      pin.addEventListener( "click", function( event ) { do_toggle_pin( event.currentTarget.dataset.unique ); } );
   }

   // NOTE: Delete - the sender's own, public or private: an edit to two spaces ("delete_options( )"), two clicks as Decline
   // is, since what was said is gone (2026-10-15). Not one between two as a direct message is (2026-11-06) - a room
   // key's note or receipt: the node lets its sender delete one, but the owner's chat does that as the receipt arrives, and one
   // deleted by hand before then would only be passed again ("chat_owner_send_keys( )").
   if( ( entry.kind === "chat" ) && ( entry.sender === ciyam.username ) && !entry.deleted && !entry.pair )
   {
      var remove = row.querySelector( ".chat-message-delete" );

      remove.hidden = false;
      remove.dataset.unique = entry.unique;
      remove.dataset.private = entry.private ? "1" : "";
      remove.title = "Delete it - for everyone; click again to confirm";

      remove.addEventListener( "click", function( event ) { do_delete_message( event.currentTarget ); } );
   }

   // NOTE: React - to someone else's message ("can_react( )"), one of the ten (2026-10-28).
   var may_react = can_react( entry, ciyam.username );

   // NOTE: An encrypted one only once it is open here, as for edit ("chat_offer_sealed_actions( )").
   row.classList.toggle( "is-unopened", unopened );

   if( may_react )
   {
      var react = row.querySelector( ".chat-message-react" );

      react.hidden = unopened;
      react.dataset.sealed = ( message_prefix( entry.text ) === "X" ) ? "1" : "";
      react.dataset.unique = entry.unique;

      react.addEventListener( "click", function( event ) { open_react_menu( event.currentTarget ); } );
   }

   // NOTE: Encrypted, and not readable here - offered as a QR code for the offline device (2026-10-30), its own or anyone's.
   if( !entry.deleted && ( sealed_qr_text( entry.text ) !== "" ) )
   {
      var qr = row.querySelector( ".chat-message-qr" );

      qr.hidden = !unopened;
      qr.dataset.text = entry.text;

      qr.addEventListener( "click", function( event ) { chat_show_qr( event.currentTarget.dataset.text ); } );
   }

   draw_reactions( row, entry.reactions || [ ], may_react );

   return node;
}

// NOTE: Each member's six hex as reactions name them - the SHA-256 of the name from the eleventh character (2026-10-29).
var g_reaction_shorts = { };

function reaction_short( name )
{
   if( !g_reaction_shorts[ name ] )
      g_reaction_shorts[ name ] = hex_sha256( name ).substring( 10, 16 );

   return g_reaction_shorts[ name ];
}

function reaction_short_names( )
{
   var names = { };

   g_members.forEach( function( member ) { names[ reaction_short( member.name ) ] = member.name; } );

   return names;
}

// NOTE: A message's reactions beneath it - each its emoji and how many, who on hover, one's own marked ("reaction_chips( )"). On
// someone else's message a chip gives that reaction, or takes one's own off; on one's own they only say who. Kept on the row
// ("data-reactions") for what a reaction then does ("apply_reaction( )").
function draw_reactions( row, reactions, may_react )
{
   row.dataset.reactions = JSON.stringify( reactions || [ ] );
   row.dataset.mayReact = may_react ? "1" : "";

   var give = may_react ? function( code ) { do_react( row.dataset.unique || "", code ); } : null;

   if( row.classList.contains( "chat-pinned" ) )
   {
      draw_pinned_reactions( row );

      return;
   }

   // NOTE: A poll's reactions are its votes - drawn against its options ("mark_poll( )").
   if( row.dataset.poll )
      fill_poll( row.querySelector( ".chat-reactions" ), JSON.parse( row.dataset.poll ), reactions, give );
   else
      fill_reactions( row.querySelector( ".chat-reactions" ), reactions, give );
}

// NOTE: The open room's polls drawn again - in the conversation and the pinned strip - once what their line says has changed (a
// close set as the poll is started).
function redraw_polls( )
{
   document.querySelectorAll( "#message_list .chat-message.is-poll" ).forEach( function( row )
   {
      if( row.dataset.reactions !== undefined )
         draw_reactions( row, JSON.parse( row.dataset.reactions ), row.dataset.mayReact === "1" );
   } );

   document.querySelectorAll( "#pinned .chat-pinned.is-poll" ).forEach( function( node ) { draw_pinned_reactions( node ); } );
}

// NOTE: A poll (2026-10-31) - its question as the message, and its options beneath with the votes for each in place of the
// reactions; an option clicked votes for it (a reaction), again takes the vote back. Only the words as text.
function mark_poll( element, text )
{
   var poll = parse_poll( text );

   // NOTE: Its question alone - in the pinned strip too, which has no options under it.
   if( poll !== null )
      draw_formatted( element, format_pieces( c_poll_marker + " " + poll.question ), links_here( element ) );

   var row = element.closest( ".chat-message, .chat-pinned" );

   if( row === null )
      return;

   var was = !!row.dataset.poll;

   row.classList.toggle( "is-poll", poll !== null );

   if( poll === null )
      delete row.dataset.poll;
   else
      row.dataset.poll = JSON.stringify( poll );

   // NOTE: Opened after the row was drawn (an encrypted one) - its reactions drawn again, as the poll they are now; and the room's
   // others too once it is one, as only the newest takes votes.
   if( ( ( poll !== null ) || was ) && ( row.dataset.reactions !== undefined ) )
      draw_reactions( row, JSON.parse( row.dataset.reactions ), row.dataset.mayReact === "1" );

   if( ( poll !== null ) && !was && row.isConnected && ( document.querySelectorAll( "#message_list > .chat-message.is-poll" ).length > 1 ) )
      redraw_polls( );

   if( ( poll !== null ) && !was && row.classList.contains( "chat-pinned" ) )
      pinned_live_first( );
}

// NOTE: The poll taking votes first in the pinned strip (2026-12-07) - before any earlier poll still pinned (kept pinned from 2026-12-07
// to 2026-12-08), or anything else. Moved once drawn, as an encrypted one is known to be a poll only once opened.
function pinned_live_first( )
{
   var live = room_live_poll( );
   var line = document.getElementById( "pinned_line" );

   if( ( live === "" ) || ( line === null ) )
      return;

   var node = Array.from( document.querySelectorAll( "#pinned > .chat-pinned.is-poll" ) ).filter( function( n ) { return n.dataset.unique === live; } )[ 0 ];

   if( node && ( line.nextElementSibling !== node ) )
      line.after( node );
}

// NOTE: The open room's poll taking votes - the newest of those drawn, in the conversation or pinned ("live_poll( )"); "" if none.
function room_live_poll( )
{
   return live_poll( Array.prototype.map.call( document.querySelectorAll( "#message_list > .chat-message.is-poll, #pinned .chat-pinned.is-poll" ),
    function( row ) { return row.dataset.unique || ""; } ) );
}

// NOTE: A pinned message's reactions - the chips saying who, or for a poll its options and votes in their own place, voted on
// there when allowed ("data-may-react"); the chips are inside the line that opens it, so a poll's buttons go after it.
function draw_pinned_reactions( node )
{
   var reactions = JSON.parse( node.dataset.reactions || "[]" );
   var chips = node.querySelector( ".chat-reactions" );
   var poll_part = node.querySelector( ".chat-pinned-poll" );

   if( node.dataset.poll )
   {
      chips.hidden = true;
      chips.textContent = "";

      fill_poll( poll_part, JSON.parse( node.dataset.poll ), reactions,
       ( node.dataset.mayReact === "1" ) ? function( code ) { do_react( node.dataset.unique || "", code ); } : null );
   }
   else
   {
      poll_part.hidden = true;
      poll_part.textContent = "";

      fill_reactions( chips, reactions, null );
   }
}

function fill_poll( holder, poll, reactions, give )
{
   holder.textContent = "";

   // NOTE: A poll before the newest in its room (2026-12-03) - its voting closed as the room opened again for the next; shown as a
   // closed one, nothing to vote with.
   var row = holder.closest( ".chat-message, .chat-pinned" );
   var unique = row ? ( row.dataset.unique || "" ) : "";
   var past = ( unique !== "" ) && ( unique !== room_live_poll( ) );

   if( past )
      give = null;

   var results = poll_results( poll, reactions, reaction_short( ciyam.username ) );
   var closed = room_has_closed( ) || past;

   // NOTE: The counts shown once you have voted - or where you cannot (its owner), or once voting has closed - so the first votes do
   // not sway the rest (the poll review, 2026-11-03: "0 · 0%" on every option before anyone had).
   var shown = !give || closed || results.options.some( function( option ) { return option.mine; } );

   var list = document.createElement( "div" );

   list.className = "chat-poll";
   list.setAttribute( "role", "group" );
   list.setAttribute( "aria-label", "Poll - " + results.votes );

   results.options.forEach( function( option )
   {
      var item = document.createElement( give ? "button" : "div" );

      item.className = "chat-poll-option" + ( option.mine ? " is-mine" : "" ) + ( option.leading ? " is-leading" : "" );

      if( give )
      {
         item.type = "button";
         item.setAttribute( "aria-pressed", option.mine ? "true" : "false" );
         item.title = option.mine ? "Your vote - click to take it back" : "Vote for this";

         item.addEventListener( "click", function( ) { give( option.code ); } );
      }

      var bar = document.createElement( "span" );

      bar.className = "chat-poll-bar";
      bar.style.width = ( shown ? option.percent : 0 ) + "%";
      bar.setAttribute( "aria-hidden", "true" );

      var letter = document.createElement( "span" );

      letter.className = "chat-poll-letter";
      letter.textContent = option.letter;

      var label = document.createElement( "span" );

      label.className = "chat-poll-choice";
      label.textContent = option.label;

      var count = document.createElement( "span" );

      count.className = "chat-poll-count";
      count.textContent = shown ? option.count + " · " + option.percent + "%" : "";

      // NOTE: Closed, the one with the most votes ticked (the poll review).
      if( closed && option.leading )
         item.classList.add( "is-winner" );

      item.appendChild( bar );
      item.appendChild( letter );
      item.appendChild( label );
      item.appendChild( count );

      list.appendChild( item );
   } );

   var total = document.createElement( "div" );

   var entry = find_room( g_room );

   total.className = "chat-poll-total";
   total.dataset.votes = String( results.total );
   total.dataset.past = past ? "1" : "";
   total.textContent = past ? poll_status_text( results.total, 0, 1, new Date( ) )
    : poll_status_text( results.total, poll_voters( ), entry ? Number( entry.closes || 0 ) : 0, new Date( ) );

   list.appendChild( total );

   var outcome = closed ? poll_outcome( results ) : "";

   if( outcome !== "" )
   {
      var said = document.createElement( "div" );

      said.className = "chat-poll-outcome";
      said.textContent = outcome;

      list.appendChild( said );
   }

   holder.appendChild( list );
   holder.hidden = false;

   update_poll_bar( );
}

// NOTE: The chips themselves - "give", what one does when clicked, or null for chips that only say who (one's own message, and the
// pinned strip).
function fill_reactions( holder, reactions, give )
{
   holder.textContent = "";

   var chips = reaction_chips( reactions, reaction_short( ciyam.username ), reaction_short_names( ) );

   chips.forEach( function( chip )
   {
      var item = document.createElement( give ? "button" : "span" );

      item.className = "chat-reaction" + ( chip.mine ? " is-mine" : "" );
      item.title = chip.label;

      item.setAttribute( "aria-label", chip.label );

      if( give )
      {
         item.type = "button";
         item.dataset.code = chip.code;

         item.setAttribute( "aria-pressed", chip.mine ? "true" : "false" );

         item.addEventListener( "click", function( ) { give( chip.code ); } );
      }
      else
         item.setAttribute( "role", "img" );

      var emoji = document.createElement( "span" );

      emoji.className = "chat-reaction-emoji";
      emoji.textContent = chip.emoji;
      emoji.setAttribute( "aria-hidden", "true" );

      var count = document.createElement( "span" );

      count.className = "chat-reaction-count";
      count.textContent = String( chip.count );
      count.setAttribute( "aria-hidden", "true" );

      item.appendChild( emoji );
      item.appendChild( count );

      holder.appendChild( item );
   } );

   holder.hidden = ( chips.length === 0 );
}

// NOTE: The "react" the ten were opened from - focus goes back to it as they close.
var g_react_for = null;

function open_react_menu( button )
{
   var menu = document.getElementById( "react_menu" );

   if( !menu.hidden && ( g_react_for === button ) )
   {
      close_react_menu( true );

      return;
   }

   if( menu.children.length === 0 )
   {
      c_reaction_emojis.forEach( function( emoji, n )
      {
         var option = document.createElement( "button" );

         option.type = "button";
         option.className = "chat-react-option";
         option.textContent = emoji;
         option.title = c_reaction_names[ n ];
         option.dataset.code = "0" + n;

         option.setAttribute( "aria-label", c_reaction_names[ n ] );

         option.addEventListener( "click", function( event )
         {
            var unique = ( g_react_for !== null ) ? ( g_react_for.dataset.unique || "" ) : "";

            close_react_menu( true );

            do_react( unique, event.currentTarget.dataset.code );
         } );

         menu.appendChild( option );
      } );

      // NOTE: Left and right move along them, as a toolbar does.
      menu.addEventListener( "keydown", function( event )
      {
         if( ( event.key !== "ArrowLeft" ) && ( event.key !== "ArrowRight" ) )
            return;

         var options = Array.prototype.slice.call( menu.children );
         var at = options.indexOf( document.activeElement );
         var next = ( at + ( ( event.key === "ArrowRight" ) ? 1 : options.length - 1 ) ) % options.length;

         options[ next ].focus( );

         event.preventDefault( );
      } );
   }

   g_react_for = button;

   var row = button.closest( ".chat-message" );
   var mine = "";

   JSON.parse( ( row && row.dataset.reactions ) || "[]" ).forEach( function( reaction )
   {
      if( reaction.people.indexOf( reaction_short( ciyam.username ) ) >= 0 )
         mine = reaction.code;
   } );

   Array.prototype.forEach.call( menu.children, function( option )
   {
      var is_mine = ( option.dataset.code === mine );

      option.classList.toggle( "is-mine", is_mine );
      option.setAttribute( "aria-pressed", is_mine ? "true" : "false" );
   } );

   menu.hidden = false;

   // NOTE: Under its "react", kept on the screen - above it if there is no room below.
   var at = button.getBoundingClientRect( );

   var left = Math.max( 8, Math.min( at.left, window.innerWidth - menu.offsetWidth - 8 ) );
   var top = at.bottom + 4;

   if( top + menu.offsetHeight > window.innerHeight - 8 )
      top = Math.max( 8, at.top - menu.offsetHeight - 4 );

   menu.style.left = left + "px";
   menu.style.top = top + "px";

   ( menu.querySelector( ".is-mine" ) || menu.firstElementChild ).focus( );
}

function close_react_menu( refocus )
{
   document.getElementById( "react_menu" ).hidden = true;

   if( refocus && ( g_react_for !== null ) && g_react_for.isConnected )
      g_react_for.focus( );

   g_react_for = null;
}

// NOTE: A reaction sent - shown at once ("apply_reaction( )"), as others see it when they next read the room whole; the answer taken
// as a read, as a pin's is. Refused, it is put back as it was; a time-out leaves it, as it most likely went.
var g_react_in_flight = false;

function do_react( unique, code )
{
   var room = g_room;

   var row = unique ? document.querySelector( "#message_list > .chat-message[data-unique=\"" + unique + "\"]" ) : null;

   // NOTE: Voted on in the pinned strip, the poll perhaps no longer in the conversation (2026-11-01).
   if( unique && ( row === null ) )
      row = document.querySelector( "#pinned .chat-pinned[data-unique=\"" + unique + "\"]" );

   if( ( room === "" ) || ( row === null ) || g_react_in_flight || room_has_closed( ) || row.classList.contains( "is-unopened" ) )
      return;

   // NOTE: A reactions only room's owner may not react (2026-10-31).
   if( posting_status( room, find_room( room ), ciyam.username, ciyam.is_admin ).no_react )
      return;

   var before = JSON.parse( row.dataset.reactions || "[]" );

   g_react_in_flight = true;

   draw_reactions( row, apply_reaction( before, code, reaction_short( ciyam.username ) ), true );

   var answered = false;

   serialised( function( )
   {
      return ciyam.create_message( room, reaction_options( unique, code ), function( response )
      {
         answered = true;

         g_react_in_flight = false;

         if( is_error_response( response ) )
         {
            if( !is_timeout_response( response ) )
            {
               if( row.isConnected )
                  draw_reactions( row, before, true );

               show_alert( "The reaction was not sent - " + reaction_refused_text( response ), "is-error", true );
            }

            return;
         }

         if( room === g_room )
            on_messages_response( response, room, false );
      } );
   } ).then( function( )
   {
      // NOTE: No answer at all - the flag let go, or every reaction after would do nothing (found by review, 2026-11-13).
      if( answered )
         return;

      g_react_in_flight = false;

      if( row.isConnected )
         draw_reactions( row, before, true );

      show_alert( "The reaction was not sent - the node didn't answer.", "is-error", true );
   } );
}

// NOTE: The first click arms it for five seconds - "delete?" - and the second sends.
function do_delete_message( button )
{
   if( !button.classList.contains( "is-armed" ) )
   {
      button.classList.add( "is-armed" );
      button.textContent = "delete?";

      window.setTimeout( function( )
      {
         button.classList.remove( "is-armed" );
         button.textContent = "delete";
      }, 5000 );

      return;
   }

   var room = g_room;
   var unique = button.dataset.unique;
   var is_private = ( button.dataset.private === "1" );

   // NOTE: Its words as the node keeps them - for Undo, which puts them back.
   var row = button.closest( ".chat-message" );
   var text = ( row !== null ) ? ( row.querySelector( ".chat-message-body" ).dataset.text || "" ) : "";

   // NOTE: Deleting the message being edited ends the edit - Send would otherwise write it back.
   if( unique === g_edit_unique )
      do_abandon_edit( );

   button.disabled = true;

   serialised( function( )
   {
      return ciyam.create_message( room, delete_options( unique, is_private ), function( response )
      {
         button.disabled = false;

         if( is_error_response( response ) )
         {
            if( !is_timeout_response( response ) )
               show_alert( error_text( response ), "is-error", true );

            return;
         }

         // NOTE: An edit rewrites the line in place, so the room is read whole again - as after an edit. With deleted messages
         // ("c_with_deletes"), or this one would be gone rather than drawn deleted, its Undo offered (2026-12-13).
         if( room === g_room )
         {
            offer_undo_delete( room, unique, is_private, text );

            load_messages( "from=" + c_with_deletes + "0", true );
         }
      } );
   } );
}

// NOTE: Your own message deleted - "Message deleted" and Undo for a few seconds (2026-12-01). Deleting is an edit to spaces, so Undo
// is an edit back to its words as the node kept them: sealed ones as they were, others escaped as when typed. The node then has it
// as it was, not marked edited.
const c_undo_delete_ms = 8000;

var g_undo_delete = null;

function offer_undo_delete( room, unique, is_private, text )
{
   hide_undo_delete( );

   // NOTE: Nor for one with a file (2026-12-15) - the file was deleted with it, so it couldn't come back.
   if( ( text.trim( ) === "" ) || ( attachment_of( text ) !== null ) )
      return;

   g_undo_delete = { room: room, unique: unique, is_private: is_private, text: text,
    timer: window.setTimeout( hide_undo_delete, c_undo_delete_ms ) };

   document.getElementById( "undo_delete_button" ).disabled = false;
   document.getElementById( "undo_delete" ).hidden = false;
}

function hide_undo_delete( )
{
   if( g_undo_delete !== null )
      window.clearTimeout( g_undo_delete.timer );

   g_undo_delete = null;

   document.getElementById( "undo_delete" ).hidden = true;
}

function do_undo_delete( )
{
   var undo = g_undo_delete;

   if( ( undo === null ) || ( undo.room !== g_room ) )
   {
      hide_undo_delete( );

      return;
   }

   document.getElementById( "undo_delete_button" ).disabled = true;

   var words = ( message_prefix( undo.text ) === "X" ) ? undo.text : escape_message_text( undo.text );

   serialised( function( )
   {
      return ciyam.create_message( undo.room, "for=" + edit_for_value( undo.unique, undo.is_private ) + ";text=" + words, function( response )
      {
         // NOTE: Not another message's Undo, offered as this one was sent (found by review, 2026-12-02).
         if( g_undo_delete === undo )
            hide_undo_delete( );

         if( is_error_response( response ) )
         {
            if( !is_timeout_response( response ) )
               show_alert( error_text( response ), "is-error", true );

            return;
         }

         if( undo.room === g_room )
            load_messages( "from=0", true );
      } );
   } );
}

// ====================================================================
// Pinned messages (the server, 2026-10-14)
// ====================================================================

// NOTE: A read of the room says which of its messages are pinned - all of them, every time - so the strip, the marks in
// the conversation and each pin button follow it.
function apply_pinned( list )
{
   // NOTE: Not a deleted one (2026-12-01) - there is nothing left of it to show.
   g_pinned = ( list || [ ] ).filter( function( message ) { return !message.deleted; } );

   var signature = pinned_signature( g_pinned );

   if( signature !== g_pinned_drawn )
   {
      g_pinned_drawn = signature;

      render_pinned( );
   }

   mark_pinned_rows( );
}

// NOTE: Open unless this account shut the room's strip on this device (2026-10-14: they should stand out).
function pinned_shut_key( )
{
   return account_storage_key( c_storage_pinned_shut_by_name, ciyam.username, ciyam.is_admin );
}

function read_pinned_shut( )
{
   try
   {
      return parse_dismissed( localStorage.getItem( pinned_shut_key( ) ) );
   }
   catch( e )
   {
      return [ ];
   }
}

function keep_pinned_shut( room, shut )
{
   try
   {
      localStorage.setItem( pinned_shut_key( ), JSON.stringify( with_pinned_shut( read_pinned_shut( ), room, shut ) ) );
   }
   catch( e )
   {
   }
}

function clear_pinned( )
{
   g_pinned = [ ];
   g_pinned_drawn = "";
   g_pinned_expanded = ( g_room === "" ) || ( read_pinned_shut( ).indexOf( g_room ) < 0 );
   g_pin_in_flight = false;

   render_pinned( );
}

function is_pinned( unique )
{
   return g_pinned.some( function( message ) { return message.unique === unique; } );
}

// NOTE: The first pinned message as the strip's line shows it, shut - an encrypted one opened, as it is open (2026-12-08: it said
// "Encrypted message - this chat cannot read it yet" until opened); drawn again once opened, if it was not already.
function pinned_first_text( message )
{
   var text = message.deleted ? "Message deleted" : message.text;

   // NOTE: A poll by its question alone, as it is drawn.
   var plain = function( words )
   {
      var poll = parse_poll( words );

      return ( poll !== null ) ? c_poll_marker + " " + poll.question : message_plain_text( words );
   };

   if( message.deleted || ( message_prefix( text ) !== "X" ) )
      return plain( text );

   var opened = chat_opened_text( text );

   if( opened !== null )
      return plain( opened );

   chat_open_message( document.createElement( "span" ), text, function( )
   {
      if( !g_pinned_expanded && ( g_pinned.length > 0 ) && ( g_pinned[ 0 ].text === text ) && ( chat_opened_text( text ) !== null ) )
         render_pinned( );
   } );

   return message_plain_text( text );
}

function render_pinned( )
{
   var host = document.getElementById( "pinned" );

   // NOTE: The strip takes room from the conversation - one read at its end stays there as the strip grows or goes.
   var list = document.getElementById( "message_list" );

   var was_at_end = ( list.scrollTop + list.clientHeight >= list.scrollHeight - 40 );

   host.textContent = "";

   // NOTE: Open, the pinned stand out (2026-10-14 - a to-do list, room guidelines); shut, the strip is one line - how
   // many, and the first. The line opens and shuts it, kept for the room on this device.
   if( g_pinned.length > 0 )
   {
      var line = document.getElementById( "tpl_pinned_line" ).content.cloneNode( true ).querySelector( ".chat-pinned-line" );

      line.id = "pinned_line";
      line.setAttribute( "aria-expanded", g_pinned_expanded ? "true" : "false" );
      line.title = g_pinned_expanded ? "Hide the pinned messages" : "Show the pinned messages";

      line.querySelector( ".chat-pinned-count" ).textContent = g_pinned.length + " pinned";
      line.querySelector( ".chat-pinned-first" ).textContent = g_pinned_expanded ? "" : pinned_first_text( g_pinned[ 0 ] );
      line.querySelector( ".chat-pinned-toggle" ).textContent = g_pinned_expanded ? "Hide" : "Show";

      line.addEventListener( "click", function( )
      {
         g_pinned_expanded = !g_pinned_expanded;

         keep_pinned_shut( g_room, !g_pinned_expanded );

         render_pinned( );

         document.getElementById( "pinned_line" ).focus( );
      } );

      host.appendChild( line );
   }

   ( g_pinned_expanded ? g_pinned : [ ] ).forEach( function( message )
   {
      var node = document.getElementById( "tpl_pinned" ).content.cloneNode( true ).querySelector( ".chat-pinned" );

      var sender = node.querySelector( ".chat-pinned-sender" );

      sender.textContent = message.sender;
      sender.style.color = "var(--color-sender-" + sender_colour_index( message.sender ) + ")";

      var when = node.querySelector( ".chat-pinned-when" );

      when.textContent = day_label( message.unique ) + " " + unique_to_time( message.unique ).substring( 0, 5 );
      when.title = unique_to_full( message.unique );

      // NOTE: Its reactions known before its words are drawn - a poll among them is drawn as one then ("mark_poll( )"), or once
      // opened if encrypted; voted on here only as it could be in the conversation.
      node.dataset.unique = message.unique;
      node.dataset.reactions = JSON.stringify( message.reactions || [ ] );
      node.dataset.mayReact = ( can_react( message, ciyam.username ) && !room_has_closed( )
       && !posting_status( g_room, find_room( g_room ), ciyam.username, ciyam.is_admin ).no_react ) ? "1" : "";

      if( message.deleted )
         node.querySelector( ".chat-pinned-text" ).textContent = "Message deleted";
      else
         draw_message_text( node.querySelector( ".chat-pinned-text" ), message.text );

      draw_pinned_reactions( node );

      var open = node.querySelector( ".chat-pinned-open" );

      if( document.querySelector( "#message_list > [data-unique=\"" + message.unique + "\"]" ) === null )
         open.title = "No longer in the conversation - click to read it here";

      open.addEventListener( "click", function( ) { show_pinned_message( message.unique, node ); } );

      // NOTE: The room's owner unpins, whoever wrote it (2026-10-30) - in a direct message, either person their own (2026-12-16).
      if( can_pin( message, ciyam.username, g_room_owner, g_room_name ) )
      {
         var unpin = node.querySelector( ".chat-pinned-unpin" );

         unpin.hidden = false;
         unpin.title = "Unpin - it stays in the conversation";

         unpin.addEventListener( "click", function( ) { do_toggle_pin( message.unique ); } );
      }

      host.appendChild( node );
   } );

   pinned_live_first( );

   show_thread_view( );

   if( was_at_end )
      list.scrollTop = list.scrollHeight;
}

// NOTE: Each row's mark, and its pin button's words - a room at its most pinned says so on the pins still to use.
function mark_pinned_rows( )
{
   var full = ( g_pinned.length >= c_most_pinned );

   document.querySelectorAll( "#message_list > [data-unique]" ).forEach( function( row )
   {
      var pinned = is_pinned( row.dataset.unique );

      row.classList.toggle( "is-pinned", pinned );

      var mark = row.querySelector( ".chat-pin-mark" );

      if( mark !== null )
         mark.hidden = !pinned;

      var pin = row.querySelector( ".chat-message-pin" );

      if( ( pin === null ) || pin.hidden )
         return;

      pin.textContent = pinned ? "unpin" : "pin";
      pin.disabled = !pinned && full;
      pin.title = pinned ? "Unpin - it stays in the conversation" : ( full ? "This room already has " + c_most_pinned
       + " pinned messages - unpin one first" : "Pin to the top of the room, for everyone in it" );
   } );
}

// NOTE: Opened from the strip - the message in its place, lit up a moment. Its original gone - a full room drops its
// oldest, and a pinned one stays until unpinned (2026-10-14) - the card shows it whole instead.
function show_pinned_message( unique, card )
{
   var row = document.querySelector( "#message_list > [data-unique=\"" + unique + "\"]" );

   if( row === null )
   {
      if( card )
         card.classList.toggle( "is-whole" );

      return;
   }

   row.scrollIntoView( { block: "center", behavior: "smooth" } );

   row.classList.remove( "is-flashed" );

   void row.offsetWidth;

   row.classList.add( "is-flashed" );
}

// NOTE: An edit to a single space pins or unpins ("pin_options( )"). The answer is the room read on from the last start
// point, its pinned set with it - taken as a read, so nothing jumps.
function do_toggle_pin( unique )
{
   var room = g_room;

   // NOTE: Not once the room has closed - a pin is an edit, which the node refuses then.
   if( ( room === "" ) || !unique || g_pin_in_flight || room_has_closed( ) )
      return;

   g_pin_in_flight = true;

   serialised( function( )
   {
      return ciyam.create_message( room, pin_options( unique ), function( response )
      {
         g_pin_in_flight = false;

         if( is_error_response( response ) )
         {
            if( !is_timeout_response( response ) )
               show_alert( pin_error_text( response ), "is-error", true );

            return;
         }

         if( room === g_room )
            on_messages_response( response, room, false );
      } );
   } );
}

function room_label( room )
{
   var entry = find_room( room );

   return ( entry && entry.name ) ? ( entry.name + " (#" + room + ")" ) : ( "#" + room );
}

function build_notice( entry )
{
   var node = document.getElementById( "tpl_notice" ).content.cloneNode( true );

   var event = entry.event;

   // NOTE: System events are timed like any other message. They were previously the one
   // kind of row with no time at all, which made the Admin room - almost entirely
   // joins and invitations - read as undated.
   var time = node.querySelector( ".chat-notice-time" );

   time.textContent = unique_to_time( entry.unique ).substring( 0, 5 );
   time.title = unique_to_full( entry.unique );

   // NOTE: What happened, and to whom - a run of joins is folded into one line ("regroup_thread( )").
   var row = node.querySelector( ".chat-notice" );

   row.dataset.verb = event.verb || "";
   row.dataset.sender = entry.sender || "";
   row.dataset.detail = event.detail || "";

   node.querySelector( ".chat-notice-icon path" ).setAttribute( "d", c_notice_icons[ event.verb ] || c_notice_icon_other );

   // NOTE: Plain words - "verify-a joined", "admin sent a private message to verify-a" -
   // from "describe_event( )" in "chat_parse.js", where every verb's wording is tested.
   // Rooms are named as this user knows them.
   node.querySelector( ".chat-notice-who" ).textContent = entry.sender + " ";

   // NOTE: Its close set again to when it closed - the room opened again (2026-12-03), for another poll ("fold_poll_notices( )").
   var reopened = ( event.verb === "closes" ) && is_reopen_notice( event.detail, entry.unique );

   row.dataset.reopen = reopened ? "1" : "";

   node.querySelector( ".chat-notice-verb" ).textContent = reopened ? "opened the room again" : describe_event( event, room_label );
   node.querySelector( ".chat-notice-detail" ).textContent = "";

   // NOTE: An invitation carries a join token, so it can be acted on directly.
   if( ( event.verb === "invite" ) && event.room && event.token )
   {
      var action = node.querySelector( ".chat-notice-action" );

      action.hidden = false;
      action.dataset.room = event.room;
      action.dataset.token = event.token;

      action.addEventListener( "click", function( ev )
      {
         var room = ev.currentTarget.dataset.room;

         // NOTE: Once the room has been joined the token is no longer needed, and
         // passing it again would be a second join attempt.
         if( is_joined( room ) )
            select_room( room, "" );
         else
         {
            select_room( room, ev.currentTarget.dataset.token );

            // NOTE: Joining changes what rooms are listed, so refresh rather than
            // waiting up to a full poll for the rail and this button to catch up.
            load_rooms( );
         }
      } );

      apply_invite_state( action );
   }

   return node;
}

function is_joined( room )
{
   return ( find_room( room ) !== null );
}

// NOTE: Whether an invitation has been taken up can change after the notice was drawn,
// so the state is applied from the current room list rather than fixed at render time.
function apply_invite_state( action )
{
   var joined = is_joined( action.dataset.room );

   // NOTE: Declined by this user - the server no longer rewrites such an invitation as
   // ":ignore" (ISS-028), so the chat reads it from the user's own ":reject" instead.
   var declined = !joined && !!declined_rooms( g_invite_messages, ciyam.username )[ action.dataset.room ];

   set_text( action, joined ? "Joined" : ( declined ? "Declined" : "Join" ) );

   action.classList.toggle( "is-joined", joined );
   action.classList.toggle( "is-declined", declined );

   action.disabled = declined;

   action.title = joined ? "Already a member - open this room"
    : ( declined ? "You declined this invitation" : "Accept this invitation and join the room" );
}

// NOTE: Called whenever the room list changes, so invitations already on screen pick up
// the fact that their room has since been joined.
function refresh_invite_actions( )
{
   var actions = document.querySelectorAll( ".chat-notice-action[data-room]" );

   for( var i = 0; i < actions.length; i++ )
      apply_invite_state( actions[ i ] );
}

function render_members( force )
{
   // NOTE: Before the list's own check - who is typing changes while the members do not.
   show_typing( );

   var signature = members_signature( );

   if( !force && ( signature === g_members_drawn ) )
      return;

   g_members_drawn = signature;

   var list = document.getElementById( "member_list" );

   var template = document.getElementById( "tpl_member" );

   reconcile_list( list, g_members,
    function( member )
    {
       return member.name;
    },
    function( member )
    {
       var row = template.content.cloneNode( true ).querySelector( ".chat-member-row" );

       var node = row.querySelector( ".chat-member" );

       person_set( node.querySelector( ".chat-member-name" ), member.name );

       node.dataset.name = member.name;

       node.addEventListener( "click", function( event )
       {
          // NOTE: In a direct message everything is private already.
          if( !room_is_dm( ) )
             add_recipient( event.currentTarget.dataset.name );
       } );

       var dm = row.querySelector( ".chat-member-dm" );

       dm.dataset.name = member.name;
       dm.setAttribute( "aria-label", "Direct message " + person_name( member.name, g_displays ) );
       dm.title = "Direct message " + person_name( member.name, g_displays );

       dm.addEventListener( "click", function( event )
       {
          open_dm( [ event.currentTarget.dataset.name ] );
       } );

       return row;
    },
    function( row, member )
    {
       var node = row.querySelector( ".chat-member" );

       // NOTE: Not beside yourself, nor admin, nor for admin ("dm_allowed( )"), and not inside a direct
       // message - it would open this one.
       row.querySelector( ".chat-member-dm" ).hidden = !dm_allowed( dm_me( ), member.name ) || room_is_dm( );

       node.classList.toggle( "is-offline", !member.online );
       node.classList.toggle( "is-self", ( member.name === ciyam.username ) );

       node.querySelector( ".chat-dot" ).classList.toggle( "is-offline", !member.online );
    } );

   var head = document.getElementById( "presence_head" );

   var heading = "Members · " + g_members.length;

   if( head.textContent !== heading )
      head.textContent = heading;

   // NOTE: Each member's open sessions, in Technical details ("+0" not connected) - the list shows only whether they are online.
   set_text( document.getElementById( "room_tech_sessions" ), g_members.map( function( member )
   {
      return member.name + " +" + member.sessions;
   } ).join( ", " ) || "-" );
}

// NOTE: What was last applied to the message box, so a listing that changes nothing about
// posting leaves it alone - applying a refusal empties the box.
var g_posting_applied = "";

function posting_key( status )
{
   return g_room + " " + status.can_post + " " + status.reason + " " + !!status.react_only;
}

// NOTE: The open room's close label as last shown - it moves on by itself ("today" to "Closed"), so each listing checks it.
var g_close_label_applied = "";

function sync_posting_rules( )
{
   if( g_room === "" )
      return;

   var entry = find_room( g_room );

   var status = posting_status( g_room, entry, ciyam.username, ciyam.is_admin );

   if( posting_key( status ) !== g_posting_applied )
      apply_posting_rules( );

   var label = entry ? room_close_label( entry.closes ) : "";

   if( label !== g_close_label_applied )
   {
      show_thread_title( );
      update_thread_meta( );
   }

   refresh_poll_totals( entry );
}

// NOTE: Each poll's line said again at each listing - how long is left moves on, the close may arrive after the poll was drawn, and
// those who can vote change as they join (found 2026-11-04: drawn before its close was known, it never said how long was left).
// Only the words, so an option focused to vote keeps its focus.
function refresh_poll_totals( entry )
{
   var closes = entry ? Number( entry.closes || 0 ) : 0;
   var now = new Date( );
   var voters = poll_voters( );

   document.querySelectorAll( "#message_list .chat-poll-total, #pinned .chat-poll-total" ).forEach( function( total )
   {
      if( total.dataset.past === "1" )
         return;

      var said = poll_status_text( Number( total.dataset.votes || 0 ), voters, closes, now );

      if( total.textContent !== said )
         total.textContent = said;
   } );
}

// NOTE: Whether the open room is past its close time.
function room_has_closed( )
{
   var entry = find_room( g_room );

   return !!entry && ( room_close_state( entry.closes ) === "closed" );
}

// NOTE: The rules themselves live in "chat_parse.js" so they are covered by the regression
// tests - this only reflects the answer in the UI.
function apply_posting_rules( )
{
   var entry = find_room( g_room );

   var status = posting_status( g_room, entry, ciyam.username, ciyam.is_admin );

   g_posting_applied = posting_key( status );

   var input = document.getElementById( "composer_input" );
   var send = document.getElementById( "composer_send" );
   var scope = document.getElementById( "composer_scope" );
   var note = document.getElementById( "composer_note" );

   input.disabled = !status.can_post;
   send.disabled = !status.can_post;
   scope.disabled = !status.can_post;

   // NOTE: Closed - the messages stay to read, without edit, pin, delete or react, and the pinned without Unpin ("chat.css").
   // Reactions only (2026-10-31) - the same but for reacting, which its owner may not either.
   var no_change = !!status.closed || !!status.no_react;

   document.getElementById( "message_list" ).classList.toggle( "is-closed", no_change );
   document.getElementById( "pinned" ).classList.toggle( "is-closed", no_change );
   document.getElementById( "message_list" ).classList.toggle( "is-no-post", !status.can_post );
   document.getElementById( "message_list" ).classList.toggle( "is-react-only", !!status.react_only );
   document.getElementById( "pinned" ).classList.toggle( "is-react-only", !!status.react_only );

   if( no_change )
      close_react_menu( );

   document.getElementById( "emoji_toggle" ).disabled = !status.can_post;
   document.getElementById( "composer_more" ).disabled = !status.can_post;

   if( !status.can_post )
      do_toggle_composer_more( false );

   if( !status.can_post )
   {
      close_emoji_panel( false );
      close_emoji_suggest( );
   }

   update_poll_bar( status );

   // NOTE: The standard note gives way on a phone; a reason the user cannot post does not.
   note.classList.toggle( "is-reason", !status.can_post );

   if( status.can_post )
   {
      note.textContent = "Ordinary chat only — system and slash messages are server-side.";

      // NOTE: Posting allowed again - the reason it was not goes, and the usual placeholder
      // comes back.
      if( input.dataset.refused === "1" )
      {
         input.dataset.refused = "";

         render_composer( );
      }
   }
   else
   {
      note.textContent = status.reason;

      g_reply = null;

      render_reply( );

      input.dataset.refused = "1";

      clear_composer( );
      // NOTE: A no entry sign, as the rail marks a room nobody can post in - a padlock is for encryption alone (2026-11-21).
      input.placeholder = status.locked ? "⛔ " + status.reason : status.reason;

      resize_composer( );
   }
}

// NOTE: A poll's room - open, and taking only votes - says how voting stands in place of the message box ("poll_bar_text( )"),
// drawn again as votes change ("fill_poll( )"). "status" from "posting_status( )", or worked out again.
function update_poll_bar( status )
{
   var entry = find_room( g_room );
   var now = status || posting_status( g_room, entry, ciyam.username, ciyam.is_admin );
   var ended = !!now.closed && !!entry && ( entry.posts === "react" );
   var on = ( !!now.react_only && !now.closed ) || ended;
   var again = ended && can_poll_again( g_room, entry, ciyam.username, ciyam.is_admin, room_is_dm( ) );

   document.getElementById( "composer" ).classList.toggle( "is-poll", on );
   document.getElementById( "composer_poll" ).hidden = !on;
   document.getElementById( "composer_poll_again" ).hidden = !again;

   if( !on )
      return;

   // NOTE: A poll's room once voting has closed (2026-12-03) - said so, and its owner offered another.
   if( ended )
   {
      document.getElementById( "composer_poll_text" ).textContent = again ? "Voting has closed - start another poll here if you like."
       : "Voting has closed.";

      return;
   }

   // NOTE: The vote in the poll taking votes - not one in a poll before it (2026-12-03).
   var live = room_live_poll( );
   var mine = ( live === "" ) ? null : document.querySelector( "#message_list > .chat-message[data-unique=\"" + live + "\"] "
    + ".chat-poll-option.is-mine .chat-poll-choice, #pinned .chat-pinned[data-unique=\"" + live + "\"] .chat-poll-option.is-mine .chat-poll-choice" );
   var until = room_close_label( entry ? entry.closes : 0 ).replace( /^Closes /, "" );

   document.getElementById( "composer_poll_text" ).textContent = poll_bar_text( until, mine ? mine.textContent : "", !!now.no_react );
}

// NOTE: Fills the Room section of the right panel - the room's number, owner, who may post
// and how many messages, with the owner's Rename and Invite. For a selected invitation only
// the number and who sent it are known.
function update_thread_meta( )
{
   var entry = find_room( g_room );

   var invite = ( g_room === "" ) ? find_invitation( g_selected_invite ) : null;

   // NOTE: A room joined from an invitation is not in the listing at first, so its owner
   // is unknown until the listing catches up - and a rename or a change of owner reaches
   // here the same way.
   if( entry )
   {
      // NOTE: A member without the key is told whose it would be ("member_key_hint( )") - redrawn once the owner is known.
      if( entry.owner !== g_room_owner )
      {
         g_room_owner = entry.owner;

         show_encryption( );

         // NOTE: A room joined from an invitation is in the listing only now - its key looked for then.
         chat_look_for_owner_key( );
      }

      if( entry.name && ( entry.name !== g_room_name ) )
      {
         g_room_name = entry.name;

         show_thread_title( );
      }
   }

   var posting = { any: "Anyone", own: "Owner only", none: "Locked", react: "Reactions only" };

   // NOTE: A direct message has no owner's controls - adding someone is a new conversation.
   var is_dm = invite ? dm_trusted( invite.name, invite.inviter ) : room_is_dm( );

   // NOTE: A room or a chat - the panel says which it describes.
   var details = is_dm ? "Chat Details" : "Room Details";

   set_text( document.getElementById( "room_panel_head" ), details );

   document.getElementById( "room_panel" ).setAttribute( "aria-label", details );
   document.getElementById( "details_toggle" ).title = details;

   var fact_name = invite ? invite.name : g_room_name;

   set_text( document.getElementById( "room_fact_name" ), is_dm ? dm_title( fact_name, ciyam.username, g_displays ) : fact_name );
   set_text( document.getElementById( "room_fact_number" ), "#" + ( invite ? invite.room : g_room ) );
   // NOTE: By display name, the username its tip (2026-12-22) - as the member list.
   person_set( document.getElementById( "room_fact_owner" ), g_room_owner || "-" );
   set_text( document.getElementById( "room_fact_posts" ), entry ? ( posting[ entry.posts ] || entry.posts ) : "-" );
   set_text( document.getElementById( "room_fact_messages" ), entry ? String( entry.total ) : "-" );
   set_text( document.getElementById( "room_fact_inviter" ), invite ? call_who( invite.inviter ) : "" );

   document.getElementById( "room_fact_owner_row" ).hidden = !!invite || is_dm;
   document.getElementById( "room_fact_posts_row" ).hidden = !!invite || is_dm;
   document.getElementById( "room_fact_messages_row" ).hidden = !!invite;

   // NOTE: The close time, once there is one; and the owner's, or admin's, field to set it or bring it forward.
   var closes = ( !invite && entry ) ? room_close_label( entry.closes ) : "";

   set_text( document.getElementById( "room_fact_closes" ), closes.replace( /^Closes /, "" ) );

   document.getElementById( "room_fact_closes_row" ).hidden = ( closes === "" );

   var closable = !invite && can_close_room( g_room, entry, ciyam.username, ciyam.is_admin, is_dm );

   document.getElementById( "room_close_part" ).hidden = !closable;

   if( closable )
      prepare_close_input( entry );

   // NOTE: A poll (2026-10-31) - from a room that can close, has no close time yet, and still takes posts; or another once a poll's
   // room has closed (2026-12-03, "can_poll_again( )").
   var poll_again = !invite && can_poll_again( g_room, entry, ciyam.username, ciyam.is_admin, is_dm );

   document.getElementById( "owner_poll" ).hidden = !poll_again
    && ( !closable || ( typeof entry.closes === "number" ) || ( entry.posts === "react" ) );
   document.getElementById( "owner_poll" ).textContent = poll_again ? "New poll" : "Start a poll";

   document.getElementById( "room_fact_inviter_row" ).hidden = !invite;

   var is_owner = !invite && !is_dm && ( ( g_room_owner === ciyam.username ) || ciyam.is_admin );

   // NOTE: Rename in the menu by the name (2026-12-15).
   document.getElementById( "room_menu_rename" ).hidden = !is_owner;

   // NOTE: Leaving - a member's, not the owner's; not for a direct message, which is a conversation rather than a room.
   var leavable = !invite && !is_dm && can_leave_room( g_room, entry, ciyam.username );

   document.getElementById( "room_leave_row" ).hidden = !leavable;

   if( !leavable || ( g_leave_armed !== g_room ) )
      disarm_leave( );

   // NOTE: The owner's choice replaces the plain text - left alone while a change is on its
   // way, so the listing catching up does not flick it back.
   var changeable = !invite && !is_dm && can_change_posting( g_room, entry, ciyam.username, ciyam.is_admin );

   var select = document.getElementById( "room_posts_select" );

   select.hidden = !changeable;

   document.getElementById( "room_fact_posts" ).hidden = changeable;

   if( changeable && !select.disabled )
      select.value = entry.posts || "any";

   show_expiry( entry, invite, is_dm );

   // NOTE: Nobody can be invited to or removed from the Admin room - it is
   // joined automatically - so the control is absent there rather than present and
   // failing. Raised against 0000001 specifically.
   document.getElementById( "owner_invite" ).hidden = is_reserved_room( g_room );

   // NOTE: Not there at all with nothing in it - the Admin room, say, has neither.
   document.getElementById( "owner_actions" ).hidden = !is_owner
    || ( document.getElementById( "owner_invite" ).hidden && document.getElementById( "owner_poll" ).hidden );

   // NOTE: The room key, if it can have one ("chat_keys.js") - not for an invitation not yet taken.
   if( invite )
      document.getElementById( "room_key_open" ).hidden = true;
   else
      chat_render_room_key( );

   sync_room_menu( );

   document.getElementById( "presence_foot" ).textContent =
    "every " + ( c_poll_interval / 1000 ) + "s from=" + c_with_deletes + ( g_start_point || "" );
}

// NOTE: The menu by the room's name in Room Details (2026-12-15) - there only if something in it is.
function sync_room_menu( )
{
   var menu = document.getElementById( "room_menu" );
   var button = document.getElementById( "room_menu_button" );
   var any = ( menu.querySelector( "button:not([hidden])" ) !== null );

   button.hidden = !any;

   if( !any && !menu.hidden )
      do_toggle_room_menu( false );
}

function do_toggle_room_menu( force )
{
   var menu = document.getElementById( "room_menu" );
   var button = document.getElementById( "room_menu_button" );
   var open = ( typeof force === "boolean" ) ? force : menu.hidden;

   if( open && button.hidden )
      open = false;

   menu.hidden = !open;
   button.setAttribute( "aria-expanded", open ? "true" : "false" );

   if( open )
   {
      var first = menu.querySelector( "button:not([hidden])" );

      if( first !== null )
         first.focus( );
   }
}

function do_room_menu( choice )
{
   do_toggle_room_menu( false );

   if( choice === "rename" )
      do_open_rename_room( );
   else if( choice === "key" )
      do_open_room_key_dialog( );
}

// NOTE: Leaving the open room - asked again in place, as removing a person is. Gone from the rail at once; the server's
// ":left" notice is the room's to keep. To come back someone must invite them, General included (2026-10-12).
var g_leave_armed = "";

function do_arm_leave( )
{
   g_leave_armed = g_room;

   set_text( document.getElementById( "room_leave_text" ), "Leave " + g_room_name + "? To come back, someone will have to invite you." );

   document.getElementById( "room_leave" ).hidden = true;
   document.getElementById( "room_leave_confirm" ).hidden = false;
   document.getElementById( "room_leave_stay" ).focus( );
}

function disarm_leave( )
{
   g_leave_armed = "";

   document.getElementById( "room_leave" ).hidden = false;
   document.getElementById( "room_leave_confirm" ).hidden = true;
}

function do_cancel_leave( )
{
   disarm_leave( );

   document.getElementById( "room_leave" ).focus( );
}

async function do_leave_room( )
{
   var room = g_leave_armed;
   var name = g_room_name;

   if( ( room === "" ) || ( room !== g_room ) )
      return;

   document.getElementById( "room_leave_go" ).disabled = true;

   // NOTE: A call in it left first (found by review, 2026-12-29) - no longer a member, they would have stayed in it, and could not have said it has
   // ended.
   if( ( g_group_call !== null ) && ( g_group_call.room === room ) )
      await do_leave_group_call( );

   if( ( g_call !== null ) && ( g_call.room === room ) )
      do_hang_up_call( );

   var response = String( await serialised( function( )
   {
      return answer_of( function( take ) { return ciyam.delete_message_room( room, take ); } );
   } ) );

   var left = !is_error_response( response );
   var problem = error_text( response );

   // NOTE: The lock refuses either the leaving or the telling of it ("busy_refusal_next( )") - the rooms say which, as leaving one already
   // left stops its owner inviting them back (found by review, 2026-12-30).
   if( is_irc_lock_refusal( response ) )
   {
      var rooms = await listed_rooms( );

      left = ( rooms !== null ) && !rooms.some( function( entry ) { return entry.room === room; } );

      if( rooms === null )
         problem = "The node is busy, so it isn't known if you left " + name + " - see if it is still listed before leaving again.";
   }

   document.getElementById( "room_leave_go" ).disabled = false;

   disarm_leave( );

   if( !left )
   {
      show_alert( problem, "is-error" );

      return;
   }

   g_rooms = g_rooms.filter( function( entry ) { return entry.room !== room; } );

   voice_drop_room( room );

   if( g_room === room )
   {
      g_room = "";
      g_start_point = "";
      g_members = [ ];
      g_reply = null;

      clear_pinned( );
   }

   show_thread_view( );
   render_rooms( true );

   show_alert( "You left " + name + ".", "is-info" );

   load_rooms( );
}

// NOTE: Who may post, changed by the owner or admin from Room Details. The server posts an
// ":allows set to ..." notice into the room, and the listing follows on the next refresh.
async function do_change_posting( )
{
   var select = document.getElementById( "room_posts_select" );

   var room = g_room;
   var entry = find_room( room );
   var value = posts_request_value( select.value );

   if( !entry || ( value === "" ) || ( select.value === entry.posts ) )
      return;

   select.disabled = true;

   ciyam.error = "";

   var answer = await serialised( function( )
   {
      return answer_of( function( take ) { return ciyam.update_message_room( room, "posts=" + value, take ); } );
   } );

   select.disabled = false;

   if( is_error_response( answer ) || ( ciyam.error !== "" ) )
   {
      show_alert( error_text( is_error_response( answer ) ? answer : ciyam.error ), "is-error" );

      select.value = entry.posts || "any";

      return;
   }

   // NOTE: Straight away rather than on the next listing, so the message box follows at once.
   entry.posts = select.value;

   apply_posting_rules( );
   update_thread_meta( );

   load_rooms( );
}

// NOTE: How long the room's messages last (2026-12-14) - said once set, and the owner's, or admin's, choice in its place. Left alone
// while a change is on its way, as posting is.
// NOTE: The node answers a change before its script has kept it, so a listing just after can still have the old expiry - what was
// asked for is shown until a listing agrees, or for "c_expiry_asked_ms" at most (found by the suite: it flicked back to Never).
const c_expiry_asked_ms = 15000;

var g_expiry_asked = null;

function show_expiry( entry, invite, is_dm )
{
   var expiry = ( !invite && entry && ( entry.expiry > 0 ) ) ? entry.expiry : 0;

   if( !invite && ( g_expiry_asked !== null ) && ( g_expiry_asked.room === g_room ) )
   {
      if( ( expiry === g_expiry_asked.seconds ) || ( Date.now( ) - g_expiry_asked.at > c_expiry_asked_ms ) )
         g_expiry_asked = null;
      else
         expiry = g_expiry_asked.seconds;
   }

   var changeable = !invite && can_change_expiry( g_room, entry, ciyam.username, ciyam.is_admin, is_dm );

   set_text( document.getElementById( "room_fact_expiry" ), expiry_label( expiry ) );

   document.getElementById( "room_fact_expiry_row" ).hidden = !changeable && ( expiry === 0 );
   document.getElementById( "room_fact_expiry" ).hidden = changeable;

   var select = document.getElementById( "room_expiry_select" );

   select.hidden = !changeable;

   if( !changeable || select.disabled )
      return;

   var choices = expiry_choices( expiry );
   var drawn = choices.map( function( choice ) { return choice.seconds; } ).join( "," );

   if( select.dataset.choices !== drawn )
   {
      select.textContent = "";

      choices.forEach( function( choice )
      {
         var option = document.createElement( "option" );

         option.value = String( choice.seconds );
         option.textContent = choice.label;

         select.appendChild( option );
      } );

      select.dataset.choices = drawn;
   }

   select.value = String( expiry );
}

// NOTE: The node posts ":expiry set to <seconds>" into the room. Read whole again after, as what has expired is left out of a read -
// and comes back when the expiry is cleared or made longer.
async function do_change_expiry( )
{
   var select = document.getElementById( "room_expiry_select" );

   var room = g_room;
   var entry = find_room( room );
   var seconds = parseInt( select.value, 10 ) || 0;

   if( !entry || ( seconds === ( entry.expiry || 0 ) ) )
      return;

   select.disabled = true;

   ciyam.error = "";

   var answer = await serialised( function( )
   {
      return answer_of( function( take ) { return ciyam.update_message_room( room, "expiry=" + seconds, take ); } );
   } );

   select.disabled = false;

   if( is_error_response( answer ) || ( ciyam.error !== "" ) )
   {
      show_alert( error_text( is_error_response( answer ) ? answer : ciyam.error ), "is-error" );

      select.value = String( entry.expiry || 0 );

      return;
   }

   // NOTE: The listing's entry is left as it is - only a listing with the new expiry ends what was asked for being shown (found by
   // review: set here, the next redraw took it as the listing agreeing, and the listing after could still flick it back).
   g_expiry_asked = { room: room, seconds: seconds, at: Date.now( ) };

   // NOTE: Those shown as expired may not be by the new expiry - what the read brings is what the room has now.
   if( room === g_room )
   {
      g_expired_due = 0;
      g_expired_shown = [ ];

      load_messages( "from=" + c_with_deletes + "0", true );
   }

   load_rooms( );
}

// NOTE: Unread messages that expired before they were read (2026-12-23) - the entrance counts them, and a room opened to read them had
// nothing to show. "g_expired_due" is how many were unread as the room was opened, until its first read is in, by the entrance read at
// "g_expired_due_at" ("g_rooms_read_at" - its last); "g_expired_shown" the uniques of those shown, until another room is opened or this
// one again - by then they count as read.
var g_expired_due = 0;
var g_expired_due_at = 0;
var g_rooms_read_at = 0;
var g_expired_shown = [ ];

// NOTE: After a room is read whole and drawn anew - read once more, the expiry left aside, if some of the unread weren't in it, or if those
// shown were drawn over (as after an edit).
function look_for_expired( messages )
{
   var due = g_expired_due;
   var entry = find_room( g_room );

   g_expired_due = 0;

   if( entry && ( entry.expiry > 0 ) && ( ( g_expired_shown.length > 0 ) || expired_missing( said_by( messages, g_expired_due_at ), due ) ) )
      load_expired( g_room, due, g_expired_due_at, entry.expiry );
}

// NOTE: Nothing said if it can't be read - nobody asked for it. What comes besides (those read before they expired, and any said since the
// read before) isn't drawn: the next poll brings the new ones.
function load_expired( room, unread, counted_at, expiry )
{
   return serialised( function( )
   {
      return ciyam.fetch_messages( room, "from=" + c_with_deletes + "2;extra=ENHANCED", function( response )
      {
         var result = parse_fetch_response( response );

         if( ( result.error !== "" ) || ( result.rooms.length > 0 ) || ( room !== g_room ) )
            return;

         if( g_expired_shown.length === 0 )
            g_expired_shown = expired_unread( said_by( result.messages, counted_at ), unread, expiry, Math.floor( Date.now( ) / 1000 ) );

         var list = document.getElementById( "message_list" );
         var anchor = list_anchor( list );

         append_messages( result.messages.filter( function( message ) { return g_expired_shown.indexOf( message.unique ) >= 0; } ) );

         restore_list_anchor( list, anchor );

         update_thread_meta( );
      } );
   } );
}

// NOTE: Messages that expire while shown (2026-12-14) - a read leaves them out, but a read only adds and redraws, so those drawn are
// taken away here: unpinned, and first posted before now less the room's expiry. Not one being edited, nor those shown as expired
// ("load_expired( )"); a day left empty goes too.
function drop_expired_rows( )
{
   var entry = find_room( g_room );

   if( !entry || !( entry.expiry > 0 ) )
      return;

   var list = document.getElementById( "message_list" );
   var now = Math.floor( Date.now( ) / 1000 );

   var dropped = 0;

   list.querySelectorAll( ":scope > [data-unique]" ).forEach( function( row )
   {
      var unique = row.dataset.unique;

      if( ( unique !== g_edit_unique ) && ( g_expired_shown.indexOf( unique ) < 0 ) && is_expired( unique, entry.expiry, is_pinned( unique ), now ) )
      {
         row.remove( );

         ++dropped;
      }
   } );

   if( dropped === 0 )
      return;

   list.querySelectorAll( ":scope > .chat-day" ).forEach( function( day )
   {
      if( list.querySelector( ":scope > [data-day=\"" + day.dataset.day + "\"]:not( .chat-day ):not( .chat-notice-run )" ) === null )
         day.remove( );
   } );

   regroup_thread( );
   render_seen_markers( );
   draw_replies( );
}

// NOTE: The close field offers from now to the present close time, if any - the server refuses a time in the past and
// putting one back ("Room opening may not be extended."). Left alone while being used or while a change is on its way.
function prepare_close_input( entry )
{
   var input = document.getElementById( "room_close_input" );
   var when = close_when( );

   // NOTE: Left open in another room - it was for that one.
   if( input.dataset.room !== g_room )
      when.close( );

   if( input.disabled || when.is_open( ) )
      return;

   when.set_range( local_input_time( new Date( ) ), ( typeof entry.closes === "number" ) ? local_input_time( new Date( entry.closes * 1000 ) ) : "" );

   if( input.dataset.room !== g_room )
   {
      input.dataset.room = g_room;
      input.value = "";
   }

   sync_close_set( );
}

function close_when( )
{
   if( g_close_when === null )
   {
      g_close_when = when_picker( document.getElementById( "room_close_input" ), {
         field_id: "room_close_field", placeholder: "Day and time", label: "When the room closes",
         before_text: "That time has passed - choose a later one.",
         after_text: "That is after the room closes now - a close time can only be brought forward.", on_change: sync_close_set } );
   }

   return g_close_when;
}

// NOTE: Set only once a day and time is selected (2026-10-31), and not while a change is on its way.
function sync_close_set( )
{
   var input = document.getElementById( "room_close_input" );

   document.getElementById( "room_close_set" ).disabled = input.disabled || ( close_time_from_input( input.value ) === null );
}

// NOTE: A time as a "datetime-local" field takes it, in local time.
function local_input_time( when )
{
   function pad( n )
   {
      return ( n < 10 ) ? ( "0" + n ) : String( n );
   }

   return when.getFullYear( ) + "-" + pad( when.getMonth( ) + 1 ) + "-" + pad( when.getDate( ) )
    + "T" + pad( when.getHours( ) ) + ":" + pad( when.getMinutes( ) );
}

// NOTE: Sets the open room's close time (2026-10-30: "update message <room> closes=<unix_time>"). The listing then
// carries it as "@<unix>" after the counts.
async function do_set_room_close( )
{
   var input = document.getElementById( "room_close_input" );
   var button = document.getElementById( "room_close_set" );

   var room = g_room;
   var entry = find_room( room );
   var closes = close_time_from_input( input.value );

   if( !entry )
      return;

   function problem( )
   {
      if( closes === null )
         return "Choose the day and time the room is to close.";

      if( closes <= Math.floor( Date.now( ) / 1000 ) )
         return "The close time has to be in the future.";

      // NOTE: Nor the same time, which the node takes as opening the room (found by review, 2026-12-30).
      if( ( typeof entry.closes === "number" ) && ( closes >= entry.closes ) )
         return "A close time can only be brought forward - this room already closes "
          + room_close_label( entry.closes ).replace( /^Closes /, "" ) + ".";

      return "";
   }

   if( problem( ) !== "" )
   {
      show_alert( problem( ), "is-error" );

      return;
   }

   // NOTE: Asked first, as it cannot be undone (2026-10-31) - and the time checked again after, in case it passed meanwhile.
   if( !await ask_dialog( { title: "Close " + entry.name + "?", text: "It will close " + room_close_label( closes ).replace( /^Closes /, "" )
    + " (" + when_label( input.value ) + "). From then nothing can be posted, edited or reacted to, and nobody can join. This"
    + " can't be undone - the time can only be brought forward.", yes: "Set the close", no: "Not now", danger: true } ) || ( g_room !== room ) )
      return;

   if( problem( ) !== "" )
   {
      show_alert( problem( ), "is-error" );

      return;
   }

   close_when( ).set_disabled( true );
   button.disabled = true;

   ciyam.error = "";

   var answer = await set_close_time( room, closes );

   close_when( ).set_disabled( false );
   sync_close_set( );

   if( is_error_response( answer ) || ( ciyam.error !== "" ) )
   {
      show_alert( error_text( is_error_response( answer ) ? answer : ciyam.error ), "is-error" );

      return;
   }

   input.value = "";
   sync_close_set( );

   // NOTE: Straight away rather than on the next listing, as for who may post.
   entry.closes = closes;

   // NOTE: Another room opened meanwhile - it is not the one said to close (found by review).
   if( room !== g_room )
   {
      load_rooms( );

      return;
   }

   show_alert( "This room " + room_close_label( closes ).replace( /^Closes /, "closes " ) + " - it can be brought forward, not put back.", "is-info" );

   show_thread_title( );
   update_thread_meta( );
   apply_posting_rules( );

   load_rooms( );
}

// NOTE: The poll dialog's day and time picker for when voting closes ("when_picker.js") - made the first time it is wanted, and
// shown only for Pick a time (the poll review, 2026-11-03: the calendar was all there was).
var g_poll_when = null;

// NOTE: Who can vote in the open room - its members but its owner, as a room that takes only reactions takes none from its owner
// (2026-10-31).
function poll_voters( )
{
   return g_members.filter( function( member ) { return member.name !== g_room_owner; } ).length;
}

// NOTE: A poll with a room of its own ("do_open_new_poll( )") rather than in the open room.
var g_poll_new = false;
var g_poll_picker = null;

// NOTE: The rooms' + New - a room, or a poll with a room of its own (the poll review, 2026-11-03: Start a poll was found only in
// Room Details, once a room had been made and everyone had joined).
function do_toggle_new_menu( force )
{
   var menu = document.getElementById( "room_new_menu" );
   var open = ( force === undefined ) ? menu.hidden : !!force;

   menu.hidden = !open;
   document.getElementById( "room_new" ).setAttribute( "aria-expanded", open ? "true" : "false" );

   if( open )
      menu.querySelector( "button" ).focus( );
}

function do_new_menu_choice( what )
{
   do_toggle_new_menu( false );

   if( what === "poll" )
      do_open_new_poll( );
   else
      do_open_create_room( );
}

// NOTE: Who votes in a poll with a room of its own - a people picker as the room dialog's, Everyone offered.
function poll_picker( )
{
   if( g_poll_picker === null )
   {
      g_poll_picker = people_picker( document.getElementById( "poll_picker" ), {
         list_id: "poll_picker_list", add_id: "poll_picker_add", done_id: "poll_dialog_submit", none_text: "No other users to invite.",
         on_change: function( ) { clear_poll_problem( "voters" ); } } );
   }

   return g_poll_picker;
}

// NOTE: A poll and its room in one step - the poll dialog with who votes and the room's name too, named from the question until
// it is changed. Started, the room is made, they are invited, and the poll is started in it ("do_start_poll( )").
function do_open_new_poll( )
{
   do_open_poll_dialog( );

   g_poll_new = true;

   document.getElementById( "poll_dialog_where" ).textContent = "In a room of its own - those you choose are invited, and vote as they join.";
   document.getElementById( "poll_new_part" ).hidden = false;
   document.getElementById( "poll_voters_part" ).hidden = false;
   document.getElementById( "poll_room_name" ).value = "";
   document.getElementById( "poll_room_name" ).dataset.typed = "";

   show_poll_room( false );

   poll_picker( ).reset( );
   poll_picker( ).set_everyone( true );
   poll_picker( ).set_people( invitable_names( g_known_users, ciyam.username ).map( function( name ) { return { name: name }; } ),
    "No other users to invite." );
}

// NOTE: Starting a poll (2026-10-31) - from Room Details, in a room that can close, has no close time yet and still takes
// posts. Two options to start with, up to one for each reaction.
function do_open_poll_dialog( )
{
   g_poll_new = false;
   document.getElementById( "poll_new_part" ).hidden = true;
   document.getElementById( "poll_voters_part" ).hidden = true;

   if( g_poll_when === null )
   {
      g_poll_when = when_picker( document.getElementById( "poll_close_input" ), {
         field_id: "poll_close_field", placeholder: "Day and time", label: "When voting closes",
         before_text: "That time has passed - choose a later one.", on_change: function( ) { poll_close_chosen( "pick" ); } } );

      // NOTE: A new poll's room named from its question, until its name is typed ("poll_room_name( )").
      document.getElementById( "poll_question" ).addEventListener( "input", function( )
      {
         var field = document.getElementById( "poll_room_name" );

         if( g_poll_new && ( field.dataset.typed !== "1" ) )
         {
            field.value = poll_room_name( this.value );

            show_poll_room( !document.getElementById( "poll_room_edit" ).hidden );
         }
      } );

      document.getElementById( "poll_room_name" ).addEventListener( "input", function( ) { this.dataset.typed = "1"; clear_poll_problem( "name" ); } );

      document.getElementById( "poll_question" ).addEventListener( "input", function( )
      {
         resize_poll_question( );
         clear_poll_problem( "question" );
      } );

      document.getElementById( "poll_options" ).addEventListener( "input", function( ) { clear_poll_problem( "options" ); } );

      // NOTE: The question is one line in the poll - Enter goes on to the options.
      document.getElementById( "poll_question" ).addEventListener( "keydown", function( event )
      {
         if( ( event.key === "Enter" ) && !event.isComposing )
         {
            event.preventDefault( );

            document.querySelector( "#poll_options .chat-poll-option-input" ).focus( );
         }
      } );
   }

   var voters = poll_voters( );

   document.getElementById( "poll_dialog_where" ).textContent = "In " + g_room_name + " · " + ( ( voters === 0 )
    ? "nobody else is in it yet, so invite people first - those in the room can vote" : voters + ( ( voters === 1 ) ? " person" : " people" )
    + " can vote, one vote each" );

   document.getElementById( "poll_question" ).value = "";
   document.getElementById( "poll_options" ).replaceChildren( );

   show_poll_problems( null );
   document.getElementById( "poll_close_input" ).value = "";
   document.getElementById( "poll_dialog_error" ).textContent = "";
   document.getElementById( "poll_dialog_submit" ).disabled = false;

   g_poll_when.set_range( local_input_time( new Date( ) ), "" );
   g_poll_when.close( );

   draw_poll_close_choices( );

   do_add_poll_option( false );
   do_add_poll_option( false );

   document.getElementById( "poll_dialog" ).hidden = false;
   resize_poll_question( );
   document.getElementById( "poll_question" ).focus( );
}

// NOTE: The quick choices for the close ("poll_close_choices( )"), then Pick a time for the calendar. None chosen to begin with.
function draw_poll_close_choices( )
{
   var holder = document.getElementById( "poll_close_choices" );

   holder.replaceChildren( );

   poll_close_choices( new Date( ) ).concat( [ { key: "pick", label: "Pick a time…", unix: 0 } ] ).forEach( function( choice )
   {
      var button = document.createElement( "button" );

      button.type = "button";
      button.className = "chat-poll-close-choice";
      button.textContent = choice.label;
      button.dataset.key = choice.key;
      button.setAttribute( "aria-pressed", "false" );

      button.addEventListener( "click", function( )
      {
         if( choice.key !== "pick" )
            document.getElementById( "poll_close_input" ).value = local_input_time( new Date( choice.unix * 1000 ) );

         poll_close_chosen( choice.key );

         // NOTE: Pick a time opens the month straight away (2026-11-04: it needed a second click, on the field).
         if( choice.key === "pick" )
            g_poll_when.open( );
      } );

      holder.appendChild( button );
   } );

   poll_close_chosen( "" );
}

// NOTE: A close chosen - its choice marked, the calendar shown only for Pick a time, and when it is and how long until then said.
function poll_close_chosen( key )
{
   document.querySelectorAll( "#poll_close_choices .chat-poll-close-choice" ).forEach( function( button )
   {
      button.setAttribute( "aria-pressed", ( button.dataset.key === key ) ? "true" : "false" );
   } );

   document.getElementById( "poll_close_pick" ).hidden = ( key !== "pick" );

   if( key !== "" )
      clear_poll_problem( "closes" );

   var closes = close_time_from_input( document.getElementById( "poll_close_input" ).value );

   document.getElementById( "poll_close_said" ).textContent = ( closes === null ) ? "" : poll_close_said( closes, new Date( ) );
}

// NOTE: An option's row - its letter, its words, and a remove once there are more than two. Enter in one goes to the next, or adds
// it after the last (the poll review: Enter did nothing). "focus" - the new row's field focused, as when asked for.
function do_add_poll_option( focus )
{
   var holder = document.getElementById( "poll_options" );
   var n = holder.children.length;

   if( n >= c_poll_letters.length )
      return;

   var row = document.createElement( "div" );
   var letter = document.createElement( "span" );
   var input = document.createElement( "input" );
   var remove = document.createElement( "button" );

   row.className = "chat-poll-option-row";

   letter.className = "chat-poll-letter";
   letter.setAttribute( "aria-hidden", "true" );

   input.type = "text";
   input.className = "chat-field chat-poll-option-input";
   input.maxLength = 60;
   input.autocomplete = "off";

   input.addEventListener( "keydown", function( event )
   {
      if( ( event.key !== "Enter" ) || event.isComposing )
         return;

      event.preventDefault( );

      var rows = Array.from( holder.children );
      var at = rows.indexOf( row );

      if( at < rows.length - 1 )
         rows[ at + 1 ].querySelector( "input" ).focus( );
      else if( input.value.trim( ) !== "" )
         do_add_poll_option( true );
   } );

   remove.type = "button";
   remove.className = "chat-btn chat-btn--small chat-poll-remove";
   remove.textContent = "×";

   remove.addEventListener( "click", function( )
   {
      var rows = Array.from( holder.children );
      var at = rows.indexOf( row );

      row.remove( );

      letter_poll_options( );

      var left = Array.from( holder.children );

      left[ Math.min( at, left.length - 1 ) ].querySelector( "input" ).focus( );
   } );

   row.appendChild( letter );
   row.appendChild( input );
   row.appendChild( remove );

   holder.appendChild( row );

   letter_poll_options( );

   if( focus )
      input.focus( );
}

// NOTE: The rows lettered in order again - after one is removed - and a remove only while more than two are left.
function letter_poll_options( )
{
   var rows = Array.from( document.getElementById( "poll_options" ).children );

   rows.forEach( function( row, n )
   {
      row.querySelector( ".chat-poll-letter" ).textContent = c_poll_letters[ n ];
      row.querySelector( "input" ).setAttribute( "aria-label", "Option " + c_poll_letters[ n ] );

      var remove = row.querySelector( ".chat-poll-remove" );

      remove.hidden = ( rows.length <= 2 );
      remove.setAttribute( "aria-label", "Remove option " + c_poll_letters[ n ] );
   } );

   document.getElementById( "poll_add_option" ).hidden = ( rows.length >= c_poll_letters.length );
}

function do_close_poll_dialog( )
{
   if( g_poll_when !== null )
      g_poll_when.close( );

   document.getElementById( "poll_dialog" ).hidden = true;
}

// NOTE: The first of the poll's options left empty, or the first of them.
function poll_option_needed( )
{
   var inputs = Array.from( document.querySelectorAll( "#poll_options .chat-poll-option-input" ) );
   var empty = inputs.filter( function( input ) { return input.value.trim( ) === ""; } );

   return empty[ 0 ] || inputs[ 0 ] || null;
}

// NOTE: The poll dialog's parts and where each says what it lacks ("poll_field_problems( )"), in the order shown - with the field
// that is marked, and focused when it is the first.
const c_poll_parts = [
   { key: "question", error: "poll_question_error", field: function( ) { return document.getElementById( "poll_question" ); } },
   { key: "options", error: "poll_options_error", field: poll_option_needed },
   { key: "voters", error: "poll_voters_error", field: function( ) { return document.getElementById( "poll_picker_add" ); } },
   { key: "name", error: "poll_name_error", field: function( ) { return document.getElementById( "poll_room_name" ); } },
   { key: "closes", error: "poll_closes_error", unmarked: true,
     field: function( ) { return document.querySelector( "#poll_close_choices .chat-poll-close-choice" ); } } ];

// NOTE: A new poll's room - said as a line, "Room: Lunch on Friday · Change", or its field to change it ("editing").
function show_poll_room( editing )
{
   var name = document.getElementById( "poll_room_name" ).value.trim( );

   set_text( document.getElementById( "poll_room_said_name" ), name || "named from the question" );

   document.getElementById( "poll_room_said" ).hidden = !!editing;
   document.getElementById( "poll_room_edit" ).hidden = !editing;
}

function do_change_poll_room( )
{
   show_poll_room( true );

   document.getElementById( "poll_room_name" ).focus( );
}

// NOTE: Each part's problem said under it, all at once, and the first focused - true when there are none.
function show_poll_problems( problems )
{
   // NOTE: A problem with the room's name shows its field, to put it right.
   if( problems && problems.name )
      show_poll_room( true );

   var first = null;

   c_poll_parts.forEach( function( part )
   {
      var said = problems ? ( problems[ part.key ] || "" ) : "";
      var field = part.field( );

      document.getElementById( part.error ).textContent = said;

      // NOTE: A close not chosen is not drawn on its first choice, which is only where the focus goes.
      if( field && !part.unmarked )
         field.setAttribute( "aria-invalid", said ? "true" : "false" );

      if( said && ( first === null ) )
         first = field;
   } );

   if( first !== null )
      first.focus( );

   return first === null;
}

// NOTE: A part's problem taken away once it is changed - the others stay until Start is pressed again.
function clear_poll_problem( key )
{
   c_poll_parts.forEach( function( part )
   {
      if( part.key !== key )
         return;

      document.getElementById( part.error ).textContent = "";

      var field = part.field( );

      if( field )
         field.removeAttribute( "aria-invalid" );
   } );
}

// NOTE: The question grows a line at a time as it wraps, as the message box does, to four lines (2026-11-04: a fixed box,
// its words at its top).
function resize_poll_question( )
{
   var input = document.getElementById( "poll_question" );

   input.style.height = "auto";

   var style = getComputedStyle( input );
   var borders = parseFloat( style.borderTopWidth ) + parseFloat( style.borderBottomWidth );
   var padding = parseFloat( style.paddingTop ) + parseFloat( style.paddingBottom );
   var tallest = Math.ceil( ( parseFloat( style.lineHeight ) * 4 ) + padding + borders );
   var wanted = input.scrollHeight + borders;

   input.style.height = Math.min( wanted, tallest ) + "px";
   input.style.overflowY = ( wanted > tallest ) ? "auto" : "hidden";
}

// NOTE: One step of starting a poll, through the queue - its answer, or the error the CIYAM class was left with.
function poll_step( request )
{
   ciyam.error = "";

   return serialised( function( )
   {
      return answer_of( request );
   } ).then( function( answer )
   {
      var text = String( answer || "" );

      return ( ciyam.error !== "" ) && !is_error_response( text ) ? ( "Error: " + ciyam.error ) : text;
   } );
}

// NOTE: In the server's order (2026-10-31): the poll posted - sealed in a room with a key - and pinned, the close set, then reactions
// only. The owner can post nothing once it is reactions only, so the pin goes first. A step that fails stops it, and says which.
// NOTE: The open room's pinned polls, by their uniques - from what was read ("g_pinned"), not what is drawn: the strip shut draws none,
// and a poll not yet opened isn't drawn as one (found by review, 2026-12-09). One encrypted is opened first, given a few seconds.
async function pinned_poll_uniques( )
{
   var uniques = [ ];

   for( var i = 0; i < g_pinned.length; i++ )
   {
      var message = g_pinned[ i ];
      var text = message.deleted ? "" : String( message.text || "" );

      if( message_prefix( text ) === "X" )
      {
         if( chat_opened_text( text ) === null )
            await new Promise( function( done )
            {
               var span = document.createElement( "span" );

               window.setTimeout( done, 5000 );

               // NOTE: No key, or known already (drawn at once, not "Opening…") - nothing to wait for.
               if( !chat_open_message( span, text, done ) || ( span.textContent !== "Opening…" ) )
                  done( );
            } );

         text = chat_opened_text( text ) || "";
      }

      if( ( message.unique !== "" ) && ( parse_poll( text ) !== null ) )
         uniques.push( message.unique );
   }

   return uniques;
}

async function do_start_poll( )
{
   if( g_signing_out )
      return;

   var room = g_room;
   var entry = find_room( room );
   var error = document.getElementById( "poll_dialog_error" );

   var question = document.getElementById( "poll_question" ).value;
   var options = Array.from( document.querySelectorAll( "#poll_options .chat-poll-option-input" ) ).map( function( input ) { return input.value; } );
   var closes = close_time_from_input( document.getElementById( "poll_close_input" ).value );

   // NOTE: A poll with a room of its own - its name, and someone to vote ("do_open_new_poll( )").
   var name = document.getElementById( "poll_room_name" ).value.trim( );
   var voters = g_poll_new ? poll_picker( ).chosen( ) : [ ];

   error.textContent = "";

   if( !show_poll_problems( poll_field_problems( question, options, closes, new Date( ), g_poll_new ? { chosen: voters.length, name: name } : null ) )
    || ( !g_poll_new && !entry ) )
      return;

   var when = room_close_label( closes ).replace( /^Closes /, "" );

   // NOTE: Not asked again (the poll review, 2026-11-03: a red "can't be undone" after the dialog had said it) - the dialog's own
   // line says what happens to the room.

   document.getElementById( "poll_dialog_submit" ).disabled = true;

   // NOTE: The room made first, those voting invited, and opened - keyed as any new room is, the key sent to them ("chat_key_new_room(
   // )") - then the poll started in it. Those invited join after it is posted, and see it pinned.
   var missed = "";

   if( g_poll_new )
   {
      var made = await ask_for_room( name, "for=" + invitees_option( invite_groups( voters )[ 0 ], "0" ) + ";text=" + name );

      if( made.problem !== "" )
      {
         document.getElementById( "poll_dialog_submit" ).disabled = false;
         error.textContent = made.problem;

         return;
      }

      room = await open_new_room( made.created );
      entry = find_room( room );

      if( !entry )
      {
         document.getElementById( "poll_dialog_submit" ).disabled = false;
         error.textContent = "Its room was made but could not be opened - find it in the rail, and start the poll from Room Details.";

         return;
      }

      g_poll_new = false;
      document.getElementById( "poll_new_part" ).hidden = true;
      document.getElementById( "poll_voters_part" ).hidden = true;

      missed = await invite_missed( room, voters, made.uninvited );

      await chat_key_new_room( room, voters );

      // NOTE: Said now, as what stops the poll says only that - and again with its being started.
      if( missed !== "" )
         show_alert( missed, "is-error" );
   }

   var text = poll_text( question, options );
   var sealing = await chat_seal_here( text );

   if( sealing.sealed && ( sealing.text === "" ) )
   {
      document.getElementById( "poll_dialog_submit" ).disabled = false;
      error.textContent = "The poll is too long to encrypt - shorten the question or the options.";

      return;
   }

   if( !sealing.sealed && !await chat_may_send_unsealed( ) )
   {
      document.getElementById( "poll_dialog_submit" ).disabled = false;

      return;
   }

   var sent = poll_sent( sealing.sealed ? sealing.text : escape_message_text( text ) );

   // NOTE: Another poll in a poll's room once voting has closed (2026-12-03) - the room opened again by setting its close to the time
   // it closed ("@irc_prior_<room>": votes on anything before then refused), and set to take posts for the poll. Then on as for the
   // first. Its earlier polls unpinned, so only the new one is (2026-12-08: the older ones "don't need to be pinned" - they stay in the
   // conversation, closed; from 2026-12-07 they had been kept pinned too).
   if( !g_poll_new && can_poll_again( room, entry, ciyam.username, ciyam.is_admin, room_is_dm( ) ) )
   {
      var reopen = [
         { what: "opened again", request: function( done ) { return ciyam.update_message_room( room, "closes=" + entry.closes, done ); } },
         { what: "set to take the poll", request: function( done ) { return ciyam.update_message_room( room, "posts=ANY", done ); } } ];

      var earlier = ( room === g_room ) ? await pinned_poll_uniques( ) : [ ];

      earlier.forEach( function( old )
      {
         reopen.push( { what: "cleared of an earlier poll's pin",
          request: function( done ) { return ciyam.create_message( room, pin_options( old ), done ); } } );
      } );

      for( var r = 0; r < reopen.length; r++ )
      {
         var reopened = await poll_step( reopen[ r ].request );

         if( is_error_response( reopened ) )
         {
            document.getElementById( "poll_dialog_submit" ).disabled = false;
            error.textContent = "The room could not be " + reopen[ r ].what + ": " + error_text( reopened );

            load_rooms( );

            return;
         }

         if( r === 0 )
            entry.closes = null;
         else if( r === 1 )
            entry.posts = "any";
      }

      // NOTE: What the steps said - the room opened again, who may post - read now, before the poll's own post is drawn. Each request
      // takes what is new to this device, so the next step's took the opening's notice and answered only "[okay]"; and with nothing
      // new left, a read from the start point answers "no new messages" - so the room is read whole (2026-12-12: the owner never saw
      // it opened again, unless a poll came between the steps).
      if( room === g_room )
         await load_messages( "from=0", false );
   }

   var posted = await poll_step( function( done ) { return ciyam.create_message( room, send_message_options( sent, "", [ ] ), done ); } );

   // NOTE: In the room, but the node was too busy to give it back ("watch_timeouts( )") - read, or it was said not to be there and posted
   // again (found by review, 2026-12-30).
   var is_in_room = ( posted === "" );

   if( is_in_room )
      posted = await poll_step( function( done ) { return ciyam.fetch_messages( room, "from=0", done ); } );

   var mine = is_error_response( posted ) ? [ ] : parse_fetch_response( posted ).messages.filter( function( message )
   {
      return ( message.sender === ciyam.username ) && ( message.kind === c_kind_chat ) && !message.private;
   } );

   if( ( mine.length === 0 ) && is_in_room )
   {
      do_close_poll_dialog( );

      show_alert( "The poll was posted, but the node was too busy to set when voting closes - delete it and start it again.", "is-error" );

      return;
   }

   if( mine.length === 0 )
   {
      document.getElementById( "poll_dialog_submit" ).disabled = false;
      error.textContent = "The poll could not be posted: " + ( is_error_response( posted ) ? error_text( posted ) : "it was not found after." );

      return;
   }

   do_close_poll_dialog( );

   if( room === g_room )
      on_messages_response( posted, room, false, false, true );

   var unique = mine[ mine.length - 1 ].unique;

   var steps = [
      { what: "pinned", request: function( done ) { return ciyam.create_message( room, pin_options( unique ), done ); } },
      { what: "given its close time", closes: closes },
      { what: "set to take reactions only", request: function( done ) { return ciyam.update_message_room( room, "posts=REACT", done ); } } ];

   for( var i = 0; i < steps.length; i++ )
   {
      var answer = steps[ i ].closes ? await set_close_time( room, steps[ i ].closes ) : await poll_step( steps[ i ].request );

      if( is_error_response( answer ) )
      {
         show_alert( "The poll was posted but the room could not be " + steps[ i ].what + ": " + error_text( answer )
          + ( ( missed !== "" ) ? ( " " + missed ) : "" ), "is-error" );

         load_rooms( );

         return;
      }

      if( ( i === 0 ) && ( room === g_room ) )
         on_messages_response( answer, room, false );
   }

   // NOTE: Straight away rather than on the next listing, as for a close and who may post.
   entry.closes = closes;
   entry.posts = "react";

   if( room === g_room )
   {
      redraw_polls( );

      show_alert( "The poll is started - voting closes " + when + "." + ( ( missed !== "" ) ? ( " " + missed ) : "" ),
       ( missed !== "" ) ? "is-error" : "is-info" );

      show_thread_title( );
      update_thread_meta( );
      apply_posting_rules( );
   }
   else if( missed !== "" )
      show_alert( missed, "is-error" );

   load_rooms( );
}

// NOTE: An upward arrow, for Send on a phone.
function send_arrow( )
{
   var svg = document.createElementNS( "http://www.w3.org/2000/svg", "svg" );
   var path = document.createElementNS( "http://www.w3.org/2000/svg", "path" );

   svg.setAttribute( "viewBox", "0 0 20 20" );
   svg.setAttribute( "width", "18" );
   svg.setAttribute( "height", "18" );
   svg.setAttribute( "aria-hidden", "true" );
   svg.setAttribute( "focusable", "false" );
   svg.setAttribute( "class", "chat-send-arrow" );

   path.setAttribute( "d", "M10 16V4M4.5 9.5L10 4l5.5 5.5" );
   path.setAttribute( "fill", "none" );
   path.setAttribute( "stroke", "currentColor" );
   path.setAttribute( "stroke-width", "2" );
   path.setAttribute( "stroke-linecap", "round" );
   path.setAttribute( "stroke-linejoin", "round" );

   svg.appendChild( path );

   return svg;
}

// ====================================================================
// Formatting - colour and style (2026-10-15; "Message Formatting Design")
// ====================================================================

// NOTE: The console's colour letters, named for the palette's buttons - "ansi.cin" calls blue azure and yellow orange.
const c_format_colour_names = { K: "black", R: "red", G: "green", O: "orange", A: "azure", P: "purple", C: "cyan", W: "white" };

// NOTE: The selected words in the box, kept - a tap on the bar can take the focus, and the selection with it, on a phone.
var g_format_selection = { start: 0, end: 0 };

// NOTE: The styled box (2026-10-18) - with Codes off the box holds the words alone and these are their styles, a character
// each ("format_styled_edit( )" in "chat_parse.js"); with Codes on the box holds the console's codes, as before. This browser remembers
// which (2026-10-18).
const c_storage_format_codes = "cws.format_codes";

var g_composer_chars = [ ];
var g_composer_codes = false;

// NOTE: The styled box's own undo ("format_history( )") - with Codes on the browser's own, as before.
var g_composer_history = format_history( [ ], 0, 0 );

function reset_composer_history( )
{
   var input = document.getElementById( "composer_input" );

   g_composer_history = format_history( g_composer_chars, input.selectionStart, input.selectionEnd );
}

// NOTE: Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z), and the browser's own Undo and Redo - its menus, or shaking an iPhone - in the
// styled box: the words, their styles and the selection as they were.
function composer_history_step( redo )
{
   var input = document.getElementById( "composer_input" );

   sync_composer_chars( );

   var step = redo ? format_history_redo( g_composer_history ) : format_history_undo( g_composer_history );

   if( step === null )
      return;

   g_composer_history = step.history;
   g_composer_chars = step.state.chars;

   input.value = format_styled_text( g_composer_chars );
   input.setSelectionRange( step.state.start, step.state.end );

   g_format_selection = { start: step.state.start, end: step.state.end };

   composer_refresh( );
   update_format_bar( );
}

function init_composer_codes( )
{
   try
   {
      g_composer_codes = ( localStorage.getItem( c_storage_format_codes ) === "1" );
   }
   catch( e )
   {
      g_composer_codes = false;
   }

   show_composer_codes( );
}

function show_composer_codes( )
{
   document.getElementById( "composer" ).classList.toggle( "is-styled", !g_composer_codes );
   document.getElementById( "composer_codes" ).checked = g_composer_codes;
}

// NOTE: Codes ticked or not - the box turned into the console's shorthand, or read back into words and styles.
function do_toggle_codes( on )
{
   var input = document.getElementById( "composer_input" );

   if( on === g_composer_codes )
      return;

   if( on )
   {
      sync_composer_chars( );

      input.value = format_styled_to_shorthand( g_composer_chars );
   }
   else
   {
      g_composer_chars = format_styled_from_shorthand( input.value );
      input.value = format_styled_text( g_composer_chars );
   }

   g_composer_codes = on;

   try
   {
      localStorage.setItem( c_storage_format_codes, on ? "1" : "0" );
   }
   catch( e )
   {
   }

   show_composer_codes( );
   on_composer_input( );
   reset_composer_history( );
   update_format_bar( );

   if( !input.disabled && has_fine_pointer( ) )
   {
      input.focus( );
      input.setSelectionRange( input.value.length, input.value.length );
   }
}

// NOTE: The styles caught up with the box's words when they were set without an "input" - the browser putting them back on
// returning to the page, or a script - so what is sent is always what is in the box (found by the suites, 2026-10-18).
function sync_composer_chars( )
{
   var input = document.getElementById( "composer_input" );

   if( !g_composer_codes && ( format_styled_text( g_composer_chars ) !== input.value ) )
      g_composer_chars = format_styled_edit( g_composer_chars, input.value, input.selectionEnd );
}

// NOTE: What is in the box as it is sent, escapes and all, whichever way it is shown - trimmed, unless "untrimmed".
function composer_message( untrimmed )
{
   var input = document.getElementById( "composer_input" );

   if( g_composer_codes )
      return shorthand_to_ansi( untrimmed ? input.value : input.value.trim( ) );

   sync_composer_chars( );

   return format_styled_to_ansi( untrimmed ? g_composer_chars : format_styled_trim( g_composer_chars ) );
}

// NOTE: A message into the box, as it is sent - one to edit, or one put back - shown with its formatting, or as the console's codes.
function set_composer_message( text )
{
   var input = document.getElementById( "composer_input" );

   if( g_composer_codes )
      input.value = ansi_to_shorthand( text );
   else
   {
      g_composer_chars = format_styled_from_ansi( text );
      input.value = format_styled_text( g_composer_chars );
   }

   on_composer_input( );

   // NOTE: Undo starts again from the message put in - an edit's Escape is how back to before it.
   reset_composer_history( );
}

function clear_composer( )
{
   document.getElementById( "composer_input" ).value = "";

   g_composer_chars = [ ];
   g_composer_history = format_history( [ ], 0, 0 );

   // NOTE: Emptied, so no longer typing - the node told, unless a post is taking it back already ("do_send( )").
   note_typing( );
}

// NOTE: The copy behind the box, drawn with the words' colour and style. It takes the box's own font, spacing, padding and
// borders, so its letters fall where the box's do; bold is drawn as an outline and italics as a slant, and the background
// colours lose their padding ("chat_format.css"), so no letter moves.
function render_composer_mirror( )
{
   var input = document.getElementById( "composer_input" );
   var mirror = document.getElementById( "composer_mirror" );

   if( g_composer_codes )
   {
      mirror.replaceChildren( );

      return;
   }

   sync_composer_chars( );

   var style = window.getComputedStyle( input );

   [ "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "wordSpacing", "textIndent", "tabSize", "paddingTop",
    "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth",
    "boxSizing", "overflowY" ].forEach( function( property ) { mirror.style[ property ] = style[ property ]; } );

   draw_formatted( mirror, format_pieces_of( g_composer_chars ) );

   // NOTE: A last empty line keeps its height, as the box's does.
   if( ( input.value === "" ) || ( input.value.charAt( input.value.length - 1 ) === "\n" ) )
      mirror.appendChild( document.createTextNode( "\u200b" ) );

   mirror.scrollTop = input.scrollTop;
}

// ====================================================================
// Attachments (2026-12-15, "File Uploads and Quotas" in the vault) - a file sent with a message: uploaded to the sender's own files,
// named by its hash ("attachment_stored_name( )") and sealed first in a room with a key, then kept with the message by the node
// ("file="). Drawn in the message from a copy fetched with the session - a picture small, opened full size; anything else its name
// and size, saved as it is clicked. Never opened from the node's own address, where a page could read what this one keeps.

// NOTE: The file chosen to send - a "File" - or null.
var g_attachment = null;

// NOTE: A message with a file being edited - { stored, size, name } - only its words are edited, the file kept.
var g_edit_attachment = null;

// NOTE: What the node takes in one post ("/post-limit"), read once - 0 until then, or when it couldn't be told.
var g_post_limit = 0;

// NOTE: The copies fetched, by stored name - object addresses, let go at sign out ("forget_attachments( )").
var g_attachment_copies = { };

// NOTE: The picture open full size, for Save - { url, name }.
var g_viewed = null;

// NOTE: Larger pictures are offered as a file instead - each drawn in a message is fetched as the room is read.
const c_attachment_picture_most = 8 * 1000 * 1000;

// NOTE: Room for the request around a file - the node's limit is for the whole post.
const c_attachment_wrapping = 4096;

function session_query( )
{
   return "access=" + ciyam.access + "&device=" + ciyam.device + "&session=" + ciyam.sessid;
}

// NOTE: The most a file may be - the chat's own limit, or less if the node takes less in a post.
function attachment_most_bytes( )
{
   return ( g_post_limit > c_attachment_wrapping ) ? Math.min( c_attachment_most_bytes, g_post_limit - c_attachment_wrapping ) : c_attachment_most_bytes;
}

async function read_post_limit( )
{
   if( g_post_limit > 0 )
      return;

   try
   {
      var answer = await fetch( ciyam.host_info + "/post-limit" );

      g_post_limit = answer.ok ? Math.max( 0, Number( ( await answer.text( ) ).trim( ) ) || 0 ) : 0;
   }
   catch( e )
   {
      g_post_limit = 0;
   }
}

function do_attach_choose( )
{
   var input = document.getElementById( "composer_file" );

   input.value = "";
   input.click( );
}

function do_attach_chosen( input )
{
   if( input.files && ( input.files.length > 0 ) )
      set_attachment( input.files[ 0 ] );

   input.value = "";
}

// NOTE: Why "what" - "A file" or "A voice message" - can't go with the message now: "" if it can, null where nothing can be sent at all.
function attachment_refusal( what )
{
   var refusal = "";

   if( ( g_room === "" ) || document.getElementById( "composer_input" ).disabled )
      refusal = null;
   else if( g_edit_unique !== "" )
      refusal = what + " can't be added to a message being edited - send it in a new one.";
   else if( g_dm_pending[ g_room ] )
      refusal = what + " can be sent once they've accepted the conversation.";
   // NOTE: Not with a private message (2026-12-16) - those are mostly for giving room keys.
   else if( g_recipients.length > 0 )
      refusal = what + " can't be sent in a private message - send it to everyone.";

   return refusal;
}

// NOTE: A file chosen, dropped or pasted - kept to send with the next message, or why not said. One a message.
async function set_attachment( file )
{
   var input = document.getElementById( "composer_input" );
   var refusal = attachment_refusal( "A file" );

   if( refusal === null )
      return;

   if( ( refusal === "" ) && voice_is_recording( ) )
      refusal = "Finish the recording first.";

   if( refusal !== "" )
   {
      show_alert( refusal, "is-error" );

      return;
   }

   await read_post_limit( );

   var problem = upload_problem( file.size, attachment_most_bytes( ) );

   if( problem !== "" )
   {
      show_alert( problem.replace( "the node takes files", "files can be" ), "is-error" );

      return;
   }

   g_attachment = file;

   render_attachment_chip( );

   input.focus( );
}

// NOTE: Sent, or found to have been - only that one, as another may have been chosen since, in another room say.
function attachment_sent( attachment )
{
   if( attachment === null )
      return;

   voice_sent( attachment );

   if( g_attachment === attachment )
   {
      g_attachment = null;

      render_attachment_chip( );
   }
}

function do_remove_attachment( )
{
   g_attachment = null;

   render_attachment_chip( );

   document.getElementById( "composer_input" ).focus( );
}

function render_attachment_chip( progress )
{
   var chip = document.getElementById( "composer_attachment" );
   var bar = document.getElementById( "composer_attachment_progress" );

   chip.hidden = ( g_attachment === null );
   chip.classList.toggle( "is-voice", ( g_attachment !== null ) && ( voice_seconds( g_attachment.name ) >= 0 ) );

   draw_composer_audio( );
   render_composer_faint( );

   if( g_attachment !== null )
   {
      document.getElementById( "composer_attachment_name" ).textContent = g_attachment.name;
      document.getElementById( "composer_attachment_size" ).textContent = bytes_text( g_attachment.size );
   }

   bar.hidden = ( typeof progress !== "number" );

   if( typeof progress === "number" )
      bar.value = progress;

   document.getElementById( "composer_attachment_remove" ).disabled = ( typeof progress === "number" );
}

// NOTE: The file chosen put on the node - sealed first with "secret" when there is one - resolving { stored } once kept, or
// { problem }. Not sent again when the node already has it (the same file sent before): asked by its hash first.
async function upload_attachment( file, secret )
{
   // NOTE: Hashed - and sealed - by the module the keys use, read the first time it is wanted ("chat_keys_load_scripts( )").
   if( !await chat_keys_load_scripts( ) )
      return { problem: "The file couldn't be prepared - reload the page and try again." };

   var sealer = ciyam_module_named( "secure_message" );
   var bytes;

   try
   {
      bytes = new Uint8Array( await file.arrayBuffer( ) );

      if( secret !== "" )
         bytes = await sealer.seal_bytes( secret, bytes );
   }
   catch( e )
   {
      return { problem: "That file couldn't be read - " + e.message };
   }

   var hash = sealer.hex_of( await sealer.sha256_bytes( bytes ) );
   var stored = attachment_stored_name( hash, file.name, secret !== "" );

   var held = await serialised( function( )
   {
      return answer_of( function( take ) { return ciyam.fetch( ciyam.get_cws_url( ) + "/user-files/" + stored + "?" + session_query( )
       + "&format=text&options=hash", "GET", take ); } );
   } );

   if( String( held || "" ).trim( ).toLowerCase( ) === hash )
      return { stored: stored };

   return new Promise( function( resolve )
   {
      var form = new FormData( );

      form.append( "file", new Blob( [ bytes ] ), stored );

      var sending = new XMLHttpRequest( );

      sending.open( "POST", ciyam.get_upload_url( ) + "?" + session_query( ) + "&override=" + stored );

      sending.upload.addEventListener( "progress", function( event )
      {
         if( event.lengthComputable && ( event.total > 0 ) )
            render_attachment_chip( event.loaded / event.total );
      } );

      sending.addEventListener( "load", function( )
      {
         if( sending.status !== 200 )
            resolve( { problem: "The node refused the file (" + sending.status + ")." } );
         else if( String( sending.responseText ).indexOf( "/.user_files/" ) < 0 )
            resolve( { problem: "The node didn't keep the file - sign in again and try once more." } );
         else
            resolve( { stored: stored } );
      } );

      sending.addEventListener( "error", function( ) { resolve( { problem: "The file didn't reach the node - check the connection and try again." } ); } );

      sending.send( form );
   } );
}

// NOTE: The secrets a sealed file in "element"'s message might open with - the room's, then the one with the other person of a
// private message - as its words are opened ("chat_open_message( )").
function attachment_secrets( element )
{
   var secrets = [ ];
   var room_secret = chat_room_secret( );
   var pair = chat_secret_with( chat_note_other( element ) );

   [ room_secret, pair ].forEach( function( secret )
   {
      if( ( secret !== "" ) && ( secrets.indexOf( secret ) < 0 ) )
         secrets.push( secret );
   } );

   return secrets;
}

// NOTE: A copy of the file in "sender"'s files - opened when sealed - as a Blob of the kind its name says, or null (gone, say).
async function fetch_attachment( sender, attachment, secrets )
{
   var key = sender + "/" + attachment.stored;

   if( g_attachment_copies.hasOwnProperty( key ) )
      return g_attachment_copies[ key ];

   var blob = null;

   try
   {
      var answer = await fetch( user_file_url( ciyam.host_info, sender, attachment.stored, session_query( ) ) );

      if( answer.ok )
      {
         var bytes = new Uint8Array( await answer.arrayBuffer( ) );

         if( attachment.sealed !== "" )
         {
            var loaded = await chat_keys_load_scripts( );
            var sealer = ciyam_module_named( "secure_message" );
            var opened = null;

            for( var i = 0; loaded && ( i < secrets.length ) && ( opened === null ); i++ )
            {
               try
               {
                  opened = await sealer.open_bytes( secrets[ i ], bytes );
               }
               catch( e )
               {
                  opened = null;
               }
            }

            bytes = opened;
         }

         if( bytes !== null )
            blob = new Blob( [ bytes ], { type: attachment_kind( attachment.name ) } );
      }
   }
   catch( e )
   {
      blob = null;
   }

   if( blob !== null )
      g_attachment_copies[ key ] = blob;

   return blob;
}

// NOTE: A picture's kind from its name, for drawing it from a copy. Not an SVG's (2026-12-29) - it can hold a script, which an "img" doesn't run
// but a copy opened in a tab of its own would, as this page's.
function attachment_kind( name )
{
   var found = /\.([a-z0-9]+)$/i.exec( String( name || "" ) );
   var kinds = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif" };

   return ( found && kinds[ found[ 1 ].toLowerCase( ) ] ) || audio_type( name ) || "application/octet-stream";
}

// NOTE: The file in a message, after its words - a picture drawn small (fetched now), or its name and size to save. "File
// removed" once it has gone from the sender's files.
function draw_attachment( element, attachment )
{
   var sender = element.dataset.sender || "";
   var box = document.createElement( "div" );

   box.className = "chat-attachment";

   var picture = attachment_drawn( attachment.name, file_is_picture ) && ( attachment.size <= c_attachment_picture_most ) && ( sender !== "" );

   var button = document.createElement( "button" );

   button.type = "button";
   button.className = picture ? "chat-attachment-picture" : "chat-attachment-file";
   button.title = picture ? "Open " + attachment.name : "Save " + attachment.name;

   var label = document.createElement( "span" );

   label.className = "chat-attachment-name";
   label.textContent = attachment.name;

   var size = document.createElement( "span" );

   size.className = "chat-attachment-size";
   size.textContent = bytes_text( attachment.size );

   if( picture )
   {
      button.classList.add( "is-loading" );
      button.setAttribute( "aria-label", "Picture: " + attachment.name + ", " + bytes_text( attachment.size ) );
   }
   else
   {
      button.appendChild( label );
      button.appendChild( size );
   }

   box.appendChild( button );
   element.appendChild( box );

   var secrets = attachment_secrets( element );

   var removed = function( )
   {
      button.disabled = true;
      button.className = ( picture ? "chat-attachment-picture" : "chat-attachment-file" ) + " is-removed";
      button.replaceChildren( label, size );
      button.removeAttribute( "aria-label" );
      button.title = "";
      size.textContent = "File removed";

      box.classList.remove( "is-audio" );
      box.replaceChildren( button );
   };

   if( sender === "" )
      return;

   // NOTE: Played in the message (2026-12-28) - a voice message, or another audio file.
   if( audio_type( attachment.name ) !== "" )
      draw_audio_attachment( box, sender, attachment, secrets, button, removed );

   if( picture )
   {
      fetch_attachment( sender, attachment, secrets ).then( function( blob )
      {
         if( blob === null )
         {
            removed( );

            return;
         }

         var image = document.createElement( "img" );

         image.alt = attachment.name;
         image.src = attachment_url( blob );

         button.classList.remove( "is-loading" );
         button.replaceChildren( image );
      } );
   }

   button.addEventListener( "click", function( )
   {
      button.disabled = true;

      fetch_attachment( sender, attachment, secrets ).then( function( blob )
      {
         button.disabled = false;

         if( blob === null )
            removed( );
         else if( picture )
            open_viewer( attachment_url( blob ), attachment.name );
         else
            save_copy( attachment_url( blob ), attachment.name );
      } );
   } );
}

// NOTE: One object address for each copy - kept with it, so a picture drawn again isn't another address to let go.
function attachment_url( blob )
{
   if( !blob.chat_url )
      blob.chat_url = URL.createObjectURL( blob );

   return blob.chat_url;
}

function save_copy( url, name )
{
   var link = document.createElement( "a" );

   link.href = url;
   link.download = name;

   document.body.appendChild( link );
   link.click( );
   link.remove( );
}

function open_viewer( url, name )
{
   g_viewed = { url: url, name: name };

   document.getElementById( "attachment_viewer_picture" ).src = url;
   document.getElementById( "attachment_viewer_picture" ).alt = name;
   document.getElementById( "attachment_viewer_name" ).textContent = name;
   document.getElementById( "attachment_viewer" ).hidden = false;
   document.getElementById( "attachment_viewer_close" ).focus( );
}

function do_close_viewer( )
{
   document.getElementById( "attachment_viewer" ).hidden = true;
   document.getElementById( "attachment_viewer_picture" ).removeAttribute( "src" );

   g_viewed = null;
}

function do_save_viewed( )
{
   if( g_viewed !== null )
      save_copy( g_viewed.url, g_viewed.name );
}

// NOTE: At sign out - the file chosen, and every copy fetched, let go.
function forget_attachments( )
{
   voice_forget( );

   g_attachment = null;
   g_edit_attachment = null;
   g_post_limit = 0;

   Object.keys( g_attachment_copies ).forEach( function( key )
   {
      if( g_attachment_copies[ key ].chat_url )
         URL.revokeObjectURL( g_attachment_copies[ key ].chat_url );
   } );

   g_attachment_copies = { };

   do_close_viewer( );
   render_attachment_chip( );
}

// NOTE: A file dropped on the conversation or the message box, or a picture pasted into the box, is taken as one chosen.
function install_attachments( )
{
   var takes_files = function( event )
   {
      return !!event.dataTransfer && Array.prototype.indexOf.call( event.dataTransfer.types || [ ], "Files" ) >= 0;
   };

   [ "message_list", "composer_input_wrap" ].forEach( function( id )
   {
      var target = document.getElementById( id );

      target.addEventListener( "dragover", function( event )
      {
         if( takes_files( event ) && !document.getElementById( "composer_input" ).disabled )
            event.preventDefault( );
      } );

      target.addEventListener( "drop", function( event )
      {
         if( !takes_files( event ) || ( event.dataTransfer.files.length === 0 ) )
            return;

         event.preventDefault( );

         set_attachment( event.dataTransfer.files[ 0 ] );
      } );
   } );

   document.getElementById( "composer_input" ).addEventListener( "paste", function( event )
   {
      var files = event.clipboardData ? event.clipboardData.files : null;

      if( files && ( files.length > 0 ) )
      {
         event.preventDefault( );

         set_attachment( files[ 0 ] );
      }
   } );

   document.addEventListener( "keydown", function( event )
   {
      if( ( event.key === "Escape" ) && !document.getElementById( "attachment_viewer" ).hidden )
      {
         event.preventDefault( );

         do_close_viewer( );
      }
   } );
}

// NOTE: A stored message, drawn - one the chat cannot read (an encrypted one, "X\r" - 2026-10-20) says so in place of its
// ciphertext ("message_unreadable_label( )"). "room", for a message in the open room's list, marks one that isn't encrypted
// (2026-10-26 - "is_unencrypted_message( )"); the padlock is only for an encrypted one that can't be read.
function draw_message_text( element, text, room )
{
   // NOTE: What it replies to only once that is known - an encrypted one's as it is opened ("chat_draw_opened( )").
   draw_reply( element, "" );

   element.classList.toggle( "chat-unencrypted", ( room !== undefined ) && is_unencrypted_message( text, room, chat_secret_for_room( room ) !== "" ) );
   element.classList.remove( "chat-locked" );

   // NOTE: A file with it (2026-12-15) - its words drawn, then the file. A sealed one is opened as any sealed message is, by its
   // sealed part, and drawn once opened ("chat_draw_opened( )").
   var attachment = attachment_of( text );

   delete element.dataset.attachment;
   delete element.dataset.opening;

   if( attachment !== null )
   {
      element.dataset.attachment = attachment.stored;

      if( attachment.sealed !== "" )
         element.dataset.opening = attachment.sealed;
   }

   // NOTE: Opened, in a direct message with a key for the other person ("chat_keys.js", 2026-10-25).
   if( ( message_prefix( text ) === "X" ) && chat_open_message( element, ( attachment !== null ) ? attachment.sealed : text ) )
      return;

   if( ( attachment !== null ) && ( attachment.sealed === "" ) )
   {
      element.classList.remove( "chat-encrypted", "chat-unreadable" );

      draw_formatted( element, format_pieces( draw_reply( element, attachment.words ) ), links_here( element ) );
      draw_attachment( element, attachment );

      mark_poll( element, "" );

      return;
   }

   var unreadable = message_unreadable_label( text );

   // NOTE: Encrypted and not opened here - no key for it now (one removed, say) - so not offered to edit or react to.
   if( message_prefix( text ) === "X" )
      chat_offer_sealed_actions( element, false );

   element.classList.remove( "chat-encrypted" );
   element.classList.toggle( "chat-unreadable", unreadable !== "" );
   element.classList.toggle( "chat-locked", message_prefix( text ) === "X" );

   // NOTE: A room key sent unencrypted is cut short too ("room_key_masked( )").
   if( unreadable !== "" )
      element.textContent = unreadable;
   else
      draw_formatted( element, format_pieces( room_key_masked( draw_reply( element, text ) ) ), links_here( element ) );

   mark_poll( element, ( unreadable === "" ) ? text : "" );
}

// ====================================================================
// Replies (2026-12-31) - "reply_of( )" in "chat_parse.js" for how one is kept
// ====================================================================

// NOTE: A message's words without what it replies to, that drawn above them - in the conversation; elsewhere, a pinned line or an
// announcement, only left out. "element" the message's words.
function draw_reply( element, text )
{
   var reply = reply_of( text );
   var row = element.closest( ".chat-message" );
   var quote = ( row !== null ) ? row.querySelector( ".chat-quote" ) : null;

   if( quote !== null )
   {
      quote.hidden = ( reply === null );
      quote.dataset.unique = ( reply !== null ) ? reply.unique : "";

      quote.onclick = function( ) { show_pinned_message( quote.dataset.unique, null ); };

      if( reply !== null )
         draw_quote( quote.querySelector( ".chat-quote-name" ), quote.querySelector( ".chat-quote-line" ), reply.unique, quote );
   }

   return ( reply !== null ) ? reply.words : text;
}

function message_row( unique )
{
   return unique ? document.querySelector( "#message_list > .chat-message[data-unique=\"" + unique + "\"]" ) : null;
}

// NOTE: Who said the other message and its words on one line, from this chat's own copy - the conversation's, or a pinned one no longer
// in it - and "An earlier message" for one it has no copy of: gone, expired, or private and not sent to this person. "button", if
// given, takes the conversation to it, where it is there to go to.
function draw_quote( name, line, unique, button )
{
   var row = message_row( unique );
   var said = null;

   if( row !== null )
   {
      said = { sender: row.dataset.sender || "", text: row.querySelector( ".chat-message-body" ).dataset.text || "",
       deleted: row.classList.contains( "is-deleted" ) };
   }
   else
      said = g_pinned.filter( function( message ) { return message.unique === unique; } )[ 0 ] || null;

   if( said === null )
   {
      delete name.dataset.person;

      name.textContent = "";
      line.textContent = "An earlier message";
   }
   else
   {
      person_set( name, said.sender );
      name.style.color = "var(--color-sender-" + sender_colour_index( said.sender ) + ")";

      var attachment = attachment_of( said.text );

      line.textContent = said.deleted ? "Message deleted" : reply_line( said.text,
       ( message_prefix( said.text ) === "X" ) ? chat_opened_text( ( attachment !== null ) ? attachment.sealed : said.text ) : null );
   }

   if( button )
   {
      button.disabled = ( row === null ) || row.hidden || is_hidden_deleted( row );
      button.title = button.disabled ? "" : "Go to this message";
   }
}

// NOTE: Every reply's line drawn again, and the box's - as the message it answers arrives, is opened, edited, or deleted.
function draw_replies( )
{
   document.querySelectorAll( "#message_list > .chat-message .chat-quote:not( [hidden] )" ).forEach( function( quote )
   {
      draw_quote( quote.querySelector( ".chat-quote-name" ), quote.querySelector( ".chat-quote-line" ), quote.dataset.unique, quote );
   } );

   render_reply( );
}

var g_replies_timer = null;

// NOTE: Once for however many are opened together.
function draw_replies_soon( )
{
   if( g_replies_timer === null )
      g_replies_timer = window.setTimeout( function( ) { g_replies_timer = null; draw_replies( ); }, 0 );
}

// NOTE: The bar over the box - not while editing, when it waits behind the edit as the draft does.
function render_reply( )
{
   var bar = document.getElementById( "composer_reply" );

   bar.hidden = ( g_reply === null ) || ( g_edit_unique !== "" );

   if( !bar.hidden )
      draw_quote( document.getElementById( "composer_reply_name" ), document.getElementById( "composer_reply_line" ), g_reply.unique );
}

function begin_reply( unique )
{
   var row = message_row( unique );
   var input = document.getElementById( "composer_input" );

   if( ( row === null ) || row.classList.contains( "is-deleted" ) || input.disabled )
      return;

   if( g_edit_unique !== "" )
      do_abandon_edit( );

   var body = row.querySelector( ".chat-message-body" );

   // NOTE: One to a private message is private to the same people - said over the box, where it can be changed.
   var people = reply_people( row.dataset.sender || "", body.dataset.private === "1",
    ( body.dataset.recipients || "" ).split( "," ), ciyam.username );

   // NOTE: Not where it isn't known who that is - it would go to everyone; nor with words typed for others, which would go to these
   // instead (both found by review).
   if( ( body.dataset.private === "1" ) && ( people.length === 0 ) )
   {
      show_alert( "This private message can't be replied to - who it was sent to isn't known here.", "is-error", true );

      return;
   }

   if( ( people.length > 0 ) && ( g_recipients.length > 0 ) && ( input.value.trim( ) !== "" )
    && ( people.slice( ).sort( ).join( "," ) !== g_recipients.slice( ).sort( ).join( "," ) ) )
   {
      show_alert( "Send or clear your private message to " + name_list( g_recipients ) + " first, then reply.", "is-error", true );

      return;
   }

   end_reply( );

   g_reply = { unique: unique, before: null };

   if( people.length > 0 )
   {
      g_reply.before = g_recipients;
      g_recipients = people;

      note_typing( );
   }

   render_composer( );
   update_composer_count( );

   input.focus( );
}

// NOTE: No longer a reply. Who the box is for goes back to what it was only with nothing typed - words meant for a few must not become
// for everyone by it.
function end_reply( )
{
   if( ( g_reply !== null ) && ( g_reply.before !== null ) && ( document.getElementById( "composer_input" ).value.trim( ) === "" ) )
      g_recipients = g_reply.before;

   g_reply = null;
}

function do_cancel_reply( )
{
   end_reply( );

   render_composer( );
   update_composer_count( );

   document.getElementById( "composer_input" ).focus( );
}

// NOTE: What the box's words are sent in answer to - an edit's own, or the message being replied to - or "".
function reply_to_now( )
{
   if( g_edit_unique !== "" )
      return g_edit_reply;

   return ( g_reply !== null ) ? g_reply.unique : "";
}

// NOTE: A message's words with their colour and style - a span each run ("format_pieces( )"), the words always as text and
// the class names only from the console's codes, never from the message. With "links" its web addresses are links too ("links_here( )").
function draw_formatted( element, pieces, links )
{
   element.replaceChildren( );

   pieces.forEach( function( piece )
   {
      var style = piece.style;
      var classes = [ ];

      [ "b", "i", "s", "u" ].forEach( function( key ) { if( style[ key ] ) classes.push( "chat-fmt-" + key ); } );

      if( style.fg )
         classes.push( "chat-fg-" + style.fg );

      if( style.bg )
         classes.push( "chat-bg-" + style.bg );

      if( classes.length === 0 )
      {
         draw_words( element, piece.text, links );

         return;
      }

      var span = document.createElement( "span" );

      span.className = classes.join( " " );
      draw_words( span, piece.text, links );

      element.appendChild( span );
   } );
}

// NOTE: Words, and with "links" each web address in them as a link ("message_links( )") - the address set as a property and
// shown as text, opened in a new tab that is told neither where it came from nor given a hold on this one. Nothing is fetched
// until it is clicked, so there are no previews (the client makes no outside requests).
function draw_words( parent, text, links )
{
   ( links ? message_links( text ) : [ { text: text, url: "" } ] ).forEach( function( piece )
   {
      if( piece.url === "" )
      {
         parent.appendChild( document.createTextNode( piece.text ) );

         return;
      }

      var link = document.createElement( "a" );

      link.className = "chat-link";
      link.href = piece.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.title = "Opens " + piece.url + " in a new tab";
      link.textContent = piece.text;

      parent.appendChild( link );
   } );
}

// NOTE: Whether a message's addresses are links where it is drawn - not in the pinned strip, whose words are in a button that
// shows the message itself (its links there), as a link cannot be clicked inside one.
function links_here( element )
{
   return element.closest( "button" ) === null;
}

// NOTE: The preview above the box - while what is typed holds one of the console's codes. Not in the Admin room while its
// announcement preview shows, which draws the colour itself.
function update_format_preview( )
{
   var input = document.getElementById( "composer_input" );
   var body = document.getElementById( "format_preview_body" );

   // NOTE: Only with Codes on - with it off the box is the preview (2026-10-18).
   var showing = g_composer_codes && !input.disabled && has_shorthand_codes( input.value )
    && document.getElementById( "announcement_preview" ).hidden;

   document.getElementById( "format_preview" ).hidden = !showing;

   if( showing )
      draw_formatted( body, format_shorthand_pieces( input.value.trim( ) ) );
   else
      body.replaceChildren( );
}

function format_bar_floats( )
{
   return !window.matchMedia( "(pointer: coarse)" ).matches;
}

function remember_format_selection( )
{
   var input = document.getElementById( "composer_input" );

   if( document.activeElement === input )
      g_format_selection = { start: input.selectionStart, end: input.selectionEnd };
}

// NOTE: The bar while words are selected in the box - floating over them on a computer, docked under the box on a phone,
// where the phone's own menu comes up over the selection (2026-10-15) and covered it above the box (Vanadium).
function update_format_bar( )
{
   var input = document.getElementById( "composer_input" );
   var bar = document.getElementById( "format_bar" );
   var palette = document.getElementById( "format_palette" );
   var floats = format_bar_floats( );

   remember_format_selection( );

   // NOTE: The cursor's place kept in the undo, so an undo puts it back where the typing began.
   var shown = g_composer_history.states[ g_composer_history.at ];

   if( !g_composer_codes && ( document.activeElement === input ) && ( format_styled_text( shown.chars ) === input.value ) )
      g_composer_history = format_history_select( g_composer_history, input.selectionStart, input.selectionEnd );

   bar.classList.toggle( "is-floating", floats );
   bar.classList.toggle( "is-docked", !floats );

   var focus = document.activeElement;
   var inside = ( focus === input ) || bar.contains( focus ) || palette.contains( focus );

   bar.hidden = input.disabled || !inside || ( g_format_selection.end <= g_format_selection.start );

   if( floats && !bar.hidden )
      place_format_bar( );
   else if( !floats )
   {
      bar.style.left = "";
      bar.style.top = "";
   }

   if( bar.hidden )
      close_format_palette( );

   show_format_pressed( );
}

// NOTE: Where a place in the box is, from the box's top left - a hidden copy of the box holding the text up to it.
function composer_caret_point( input, index )
{
   var mirror = document.createElement( "div" );
   var style = window.getComputedStyle( input );

   [ "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingRight", "paddingBottom",
    "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "boxSizing", "tabSize" ]
    .forEach( function( property ) { mirror.style[ property ] = style[ property ]; } );

   mirror.style.position = "absolute";
   mirror.style.visibility = "hidden";
   mirror.style.left = "-9999px";
   mirror.style.top = "0";
   mirror.style.whiteSpace = "pre-wrap";
   mirror.style.overflowWrap = "break-word";
   mirror.style.width = input.offsetWidth + "px";
   mirror.textContent = input.value.slice( 0, index );

   var mark = document.createElement( "span" );

   mark.textContent = "\u200b";
   mirror.appendChild( mark );

   document.body.appendChild( mirror );

   var point = { left: mark.offsetLeft, top: mark.offsetTop - input.scrollTop };

   mirror.remove( );

   return point;
}

// NOTE: Above the start of the selection, as Element's - kept inside the composer's width.
function place_format_bar( )
{
   var input = document.getElementById( "composer_input" );
   var bar = document.getElementById( "format_bar" );
   var host = document.getElementById( "composer" ).getBoundingClientRect( );
   var box = input.getBoundingClientRect( );
   var point = composer_caret_point( input, g_format_selection.start );

   var left = Math.max( 4, Math.min( box.left - host.left + point.left - 8, host.width - bar.offsetWidth - 4 ) );
   var top = box.top - host.top + Math.max( point.top, 0 ) - bar.offsetHeight - 6;

   bar.style.left = left + "px";
   bar.style.top = top + "px";
}

// NOTE: Bold and the rest pressed when every selected character has them - pressing again takes them off.
function show_format_pressed( )
{
   var input = document.getElementById( "composer_input" );
   sync_composer_chars( );

   var shared = g_composer_codes ? format_selection_style( input.value, g_format_selection.start, g_format_selection.end )
    : format_styled_shared( g_composer_chars, g_format_selection.start, g_format_selection.end );

   document.querySelectorAll( "#format_bar [data-format]" ).forEach( function( button )
   {
      button.setAttribute( "aria-pressed", String( !!shared[ button.dataset.format ] ) );
   } );
}

// NOTE: A button on the selected words - they are restyled and the codes written again ("format_restyle( )"), the same
// words still selected. Through "insertText" where the browser has it, so Ctrl+Z undoes it.
function apply_format( change )
{
   var input = document.getElementById( "composer_input" );
   var selection = ( document.activeElement === input ) ? { start: input.selectionStart, end: input.selectionEnd } : g_format_selection;

   // NOTE: With Codes off the words stay as they are and only their styles change - the same words still selected. Ctrl+Z
   // in the box undoes typing, not this.
   if( !g_composer_codes )
   {
      sync_composer_chars( );

      var styled = format_styled_restyle( g_composer_chars, selection.start, selection.end, change );

      close_format_palette( );

      if( styled === null )
         return;

      g_composer_chars = styled;
      g_composer_history = format_history_record( g_composer_history, styled, selection.start, selection.end, "format", Date.now( ) );

      input.focus( );
      input.setSelectionRange( selection.start, selection.end );

      g_format_selection = { start: selection.start, end: selection.end };

      render_composer_mirror( );
      update_composer_count( );
      update_announcement_preview( );
      update_format_bar( );

      return;
   }

   var out = format_restyle( input.value, selection.start, selection.end, change );

   close_format_palette( );

   if( out === null )
      return;

   var scroll = input.scrollTop;
   var done = false;

   input.focus( );
   input.setSelectionRange( 0, input.value.length );

   try
   {
      done = document.execCommand( "insertText", false, out.text );
   }
   catch( e )
   {
      done = false;
   }

   if( !done || ( input.value !== out.text ) )
      input.value = out.text;

   input.setSelectionRange( out.start, out.end );
   input.scrollTop = scroll;

   g_format_selection = { start: out.start, end: out.end };

   on_composer_input( );
   update_format_bar( );
}

// NOTE: The colours - the console's 8 and 8 lighter, or its 8 backgrounds - as buttons above the bar. The same button again shuts it.
function do_format_palette( kind )
{
   var button = document.getElementById( ( kind === "bg" ) ? "format_background" : "format_colour" );
   var was_open = ( button.getAttribute( "aria-expanded" ) === "true" );

   close_format_palette( );

   if( was_open )
      return;

   var palette = document.getElementById( "format_palette" );
   var swatches = document.getElementById( "format_swatches" );

   var codes = ( kind === "bg" ) ? c_format_colours.map( function( c ) { return "O" + c; } )
    : c_format_colours.concat( c_format_colours.map( function( c ) { return "L" + c; } ) );

   swatches.replaceChildren( );

   codes.forEach( function( code )
   {
      var swatch = document.createElement( "button" );
      var name = c_format_colour_names[ code.slice( -1 ) ];

      swatch.type = "button";
      swatch.className = "chat-format-swatch " + ( ( kind === "bg" ) ? "chat-bg-" : "chat-fg-" ) + code;
      swatch.textContent = code;
      swatch.title = "%" + code + "%";
      swatch.setAttribute( "aria-label", ( kind === "bg" ) ? "On " + name : ( ( code.length === 2 ) ? "Light " + name : name ) );

      swatch.addEventListener( "mousedown", function( event ) { event.preventDefault( ); } );
      swatch.addEventListener( "click", function( ) { apply_format( ( kind === "bg" ) ? { bg: code } : { fg: code } ); } );

      swatches.appendChild( swatch );
   } );

   document.getElementById( "format_palette_label" ).textContent = ( kind === "bg" ) ? "Background" : "Text colour - 8, and 8 lighter";

   button.setAttribute( "aria-expanded", "true" );

   palette.hidden = false;

   var bar = document.getElementById( "format_bar" );
   var composer = document.getElementById( "composer" );

   palette.style.left = Math.max( 4, Math.min( bar.offsetLeft + button.offsetLeft - 8, composer.clientWidth - palette.offsetWidth - 4 ) ) + "px";
   palette.style.top = ( bar.offsetTop - palette.offsetHeight - 6 ) + "px";
}

function close_format_palette( )
{
   document.getElementById( "format_palette" ).hidden = true;

   [ "format_colour", "format_background" ].forEach( function( id ) { document.getElementById( id ).setAttribute( "aria-expanded", "false" ); } );
}

// NOTE: The format keys in the box - Ctrl+B, I and U on selected words; Escape shuts the palette, then the bar. True if taken.
function format_key( event )
{
   var input = document.getElementById( "composer_input" );

   if( ( event.ctrlKey || event.metaKey ) && !event.shiftKey && !event.altKey )
   {
      var flag = { b: "b", i: "i", u: "u" }[ String( event.key ).toLowerCase( ) ];

      if( flag && ( input.selectionEnd > input.selectionStart ) )
      {
         event.preventDefault( );

         apply_format( { flag: flag } );

         return true;
      }
   }

   if( event.key === "Escape" )
   {
      if( !document.getElementById( "format_palette" ).hidden )
      {
         close_format_palette( );

         return true;
      }

      if( !document.getElementById( "format_bar" ).hidden )
      {
         input.setSelectionRange( input.selectionEnd, input.selectionEnd );

         update_format_bar( );

         return true;
      }
   }

   return false;
}

function bind_format_bar( )
{
   var input = document.getElementById( "composer_input" );

   [ "select", "keyup", "mouseup", "touchend" ].forEach( function( type )
   {
      input.addEventListener( type, function( ) { window.setTimeout( update_format_bar, 0 ); } );
   } );

   input.addEventListener( "scroll", function( )
   {
      document.getElementById( "composer_mirror" ).scrollTop = input.scrollTop;

      if( !document.getElementById( "format_bar" ).hidden )
         update_format_bar( );
   } );
   input.addEventListener( "blur", function( ) { window.setTimeout( update_format_bar, 0 ); } );

   document.addEventListener( "selectionchange", function( )
   {
      if( document.activeElement === input )
         update_format_bar( );
   } );

   // NOTE: The browser's own Undo and Redo, from its menus or a phone, in the styled box - ours in place of its.
   input.addEventListener( "beforeinput", function( event )
   {
      if( g_composer_codes || ( ( event.inputType !== "historyUndo" ) && ( event.inputType !== "historyRedo" ) ) )
         return;

      event.preventDefault( );

      composer_history_step( event.inputType === "historyRedo" );
   } );

   // NOTE: The bar's own buttons keep the focus, and so the selection, in the box.
   document.querySelectorAll( "#format_bar button" ).forEach( function( button )
   {
      button.addEventListener( "mousedown", function( event ) { event.preventDefault( ); } );
   } );

   document.querySelectorAll( "#format_bar [data-format]" ).forEach( function( button )
   {
      button.addEventListener( "click", function( ) { apply_format( { flag: button.dataset.format } ); } );
   } );

   document.querySelectorAll( "#format_bar [data-palette]" ).forEach( function( button )
   {
      button.addEventListener( "click", function( ) { do_format_palette( button.dataset.palette ); } );
   } );

   document.getElementById( "format_clear" ).addEventListener( "click", function( ) { apply_format( { clear: true } ); } );

   window.addEventListener( "resize", function( ) { if( !document.getElementById( "format_bar" ).hidden ) update_format_bar( ); } );
}

// ====================================================================
// Composing
// ====================================================================

function do_composer_key( event )
{
   if( emoji_suggest_key( event ) )
      return false;

   if( !g_composer_codes && ( event.ctrlKey || event.metaKey ) && !event.altKey )
   {
      var undo_key = String( event.key ).toLowerCase( );

      if( ( undo_key === "z" ) || ( undo_key === "y" ) )
      {
         event.preventDefault( );

         composer_history_step( ( undo_key === "y" ) || event.shiftKey );

         return false;
      }
   }

   if( format_key( event ) )
      return false;

   if( ( event.key === "Enter" ) && !event.shiftKey )
   {
      event.preventDefault( );

      do_send( );

      return false;
   }

   if( event.key === "Escape" && ( g_edit_unique !== "" ) )
   {
      do_abandon_edit( );

      return false;
   }

   if( ( event.key === "Escape" ) && ( g_reply !== null ) )
   {
      do_cancel_reply( );

      event.stopPropagation( );

      return false;
   }

   // NOTE: Up in an empty box edits your last message (2026-10-15 - as Element does); not while editing already, nor
   // with a modifier, so the box's own Up is untouched once anything is typed.
   if( ( event.key === "ArrowUp" ) && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey
    && ( event.target.value === "" ) && ( g_edit_unique === "" ) && edit_last_message( ) )
   {
      event.preventDefault( );

      return false;
   }

   // NOTE: Escape in an empty box leaves private mode - a quick way back to everyone, and
   // only when nothing typed could be lost or sent to the wrong people.
   if( ( event.key === "Escape" ) && ( g_recipients.length > 0 ) && ( event.target.value === "" ) )
   {
      g_recipients = [ ];

      render_composer( );

      event.stopPropagation( );

      return false;
   }

   return true;
}

// NOTE: After a message is sent, or held - the focus back in the message box on a computer, and let go on a
// phone, so its keyboard goes and the message just sent can be seen ("keeps_focus_after_send( )").
function settle_composer( input )
{
   var coarse = !!( window.matchMedia && window.matchMedia( "(pointer: coarse)" ).matches );

   if( keeps_focus_after_send( coarse ) )
      input.focus( );
   else
      input.blur( );
}

async function do_send( )
{
   var input = document.getElementById( "composer_input" );

   // NOTE: A file goes without words too (2026-12-15) - and an edit of one may leave it none.
   var attachment = g_attachment;
   var edit_attachment = ( g_edit_unique !== "" ) ? g_edit_attachment : null;

   if( ( ( input.value.trim( ) === "" ) && ( attachment === null ) && ( edit_attachment === null ) ) || ( g_room === "" ) || g_signing_out )
      return;

   // NOTE: The room it is typed in, and who it is for and what it edits, as Send is pressed - not as they are after the waits below
   // (found by review, 2026-11-13: a room clicked meanwhile was sent it, sealed for the one before).
   var room = g_room;
   var recipients = g_recipients.slice( );
   var editing = g_edit_unique;
   var editing_private = g_edit_private;
   var reply = ( g_edit_unique === "" ) ? g_reply : null;
   var reply_to = reply_to_now( );

   // NOTE: A file chosen, then the message made private - not sent; both left as they are (2026-12-16).
   if( ( attachment !== null ) && ( recipients.length > 0 ) )
   {
      show_alert( "A file can't be sent in a private message - send it to everyone.", "is-error" );

      return;
   }

   // NOTE: As it is sent - the formatting as escapes, whichever way the box shows it.
   var text = composer_message( );

   // NOTE: With Codes on, what was typed exactly - to put back as it was if the send fails. Read back from the escapes it
   // would gain a closing "%N%", and no longer match what was sent once the server is asked whether it arrived (found by review).
   var typed = g_composer_codes ? input.value.trim( ) : null;

   close_emoji_panel( false );
   close_emoji_suggest( );

   // NOTE: Enter sends as well as the button, so the length is checked here too.
   if( message_too_long( ) )
   {
      update_composer_count( );

      return;
   }

   // NOTE: An edit saved as it was - nothing to send, so the edit is just closed (2026-10-31).
   if( ( g_edit_unique !== "" ) && edit_unchanged( g_edit_original, text ) )
   {
      do_abandon_edit( );

      return;
   }

   // NOTE: A member without the key of a room that is encrypted - nothing sent in the clear there (2026-11-05). The text is
   // left in the box, and the bar over it says what is wanted ("chat_member_keyless( )").
   if( chat_member_keyless( ) )
   {
      show_alert( "This room is encrypted - you can post here once you have its room key.", "is-error" );

      return;
   }

   // NOTE: Nobody else will read it - the conversation's only other person declined. The text is
   // left in the box.
   if( !g_dm_pending[ g_room ] && g_dm_shut[ g_room ] && ( g_edit_unique === "" ) )
   {
      show_alert( name_list( g_dm_declined[ g_room ] ) + " declined this conversation - nothing sent here would reach them.", "is-error" );

      return;
   }

   // NOTE: A new conversation's first messages wait until the others have joined - they would
   // see nothing posted before.
   var held = g_dm_pending[ g_room ];

   if( held && ( g_edit_unique === "" ) && ( attachment !== null ) )
   {
      show_alert( "A file can be sent once they've accepted the conversation.", "is-error" );

      return;
   }

   if( held && ( g_edit_unique === "" ) )
   {
      held.texts.push( reply_text( reply_to, text ) );

      g_reply = null;

      render_composer( );

      clear_composer( );

      resize_composer( );
      update_composer_count( );
      update_format_preview( );
      render_held( );

      settle_composer( input );

      return;
   }

   var options = "";

   var secret = chat_secret_for_room( room );

   // NOTE: The file put on the node first - sealed with the message's own secret where the message is sealed (2026-12-15). Not
   // where it would go unsealed and that is not agreed to ("chat_may_send_unsealed( )"), nor for a room left meanwhile.
   var stored = "";
   var label = "";
   var body = reply_text( reply_to, text );
   var unsealed_agreed = false;

   if( edit_attachment !== null )
   {
      stored = edit_attachment.stored;
      body = attachment_text( edit_attachment.size, edit_attachment.name, body );
   }
   else if( attachment !== null )
   {
      if( secret === "" )
      {
         if( !await chat_may_send_unsealed( ) )
            return;

         unsealed_agreed = true;
      }

      input.disabled = true;

      render_attachment_chip( 0 );

      var uploaded = await upload_attachment( attachment, secret );

      input.disabled = false;

      render_attachment_chip( );

      apply_posting_rules( );

      if( uploaded.problem )
      {
         show_alert( uploaded.problem, "is-error" );

         settle_composer( input );

         return;
      }

      // NOTE: Left for another room meanwhile - not sent there; the file stays the person's, unused.
      if( room !== g_room )
      {
         show_alert( "Not sent - another room was opened while the file was being sent.", "is-error" );

         return;
      }

      stored = uploaded.stored;
      body = attachment_text( attachment.size, attachment.name, body );

      // NOTE: Its name for the sender's own files (2026-12-16) - sealed with the message's secret, as the file is, so it says no more
      // than the message does.
      var shown = attachment_clean_name( attachment.name );

      label = attachment_label( ( secret === "" ) ? shown : attachment_label_sealed( await ciyam_module_named( "secure_message" )
       .seal_bytes( secret, new TextEncoder( ).encode( shown ) ) ) );
   }

   // NOTE: The server drops a lone backslash as an escape, so each is doubled to arrive as
   // typed - see "escape_message_text( )" in "chat_parse.js". Line breaks go as they are.
   var sent = escape_message_text( body );

   // NOTE: Sealed in a direct message with a key for the other person, or in a room with a room key ("chat_keys.js", 2026-10-25
   // and 26) - as it is, CRs and all, as nothing in it needs escaping. A message for some only too, as the console seals them (commit
   // "d18eb1e2", 2026-10-27: kept as "!X\r..."). An edit too, as "irc.cin" seals one (2026-10-29: encrypted messages could not
   // be edited).
   var sealing = await chat_seal_with( secret, body );

   if( sealing.sealed && ( sealing.text === "" ) )
   {
      show_alert( "That message is too long to encrypt - at most " + c_sealed_most_bytes + " bytes. Split it in two.", "is-error" );

      return;
   }

   if( sealing.sealed )
      sent = sealing.text;
   else if( room !== g_room )
   {
      // NOTE: Not to be sent unsealed for a room no longer open, where it cannot be asked about.
      show_alert( "Not sent - another room was opened while it was being prepared.", "is-error" );

      return;
   }
   else if( !unsealed_agreed && !await chat_may_send_unsealed( ) )
      return;

   options = send_message_options( sent, ( editing !== "" ) ? edit_for_value( editing, editing_private ) : "",
    ( recipients.length > 0 ) ? with_sender( recipients, ciyam.username ) : [ ], stored, label );

   // NOTE: The post takes back this user's typing at the node by itself.
   g_typing_sent_at = 0;

   clear_composer( );
   input.disabled = true;

   // NOTE: Not one begun for another message while this was being prepared.
   if( ( reply !== null ) && ( g_reply === reply ) )
   {
      g_reply = null;

      render_reply( );
   }

   resize_composer( );
   update_announcement_preview( );
   update_format_preview( );

   ciyam.error = "";

   var was_edit = ( editing !== "" );

   var failed = false;

   // NOTE: What is needed to tell, after a time-out, whether this arrived after all - see
   // "arrived_after_timeout( )". The start point is the server's, not the browser's clock. Or past the last drawn, if later - a
   // send no longer moves the start point (2026-12-12), and the same words sent just before must not count as this arriving.
   var kept = ( message_prefix( sent ) === "X" ) ? sent : body;

   if( stored !== "" )
      kept = ( sealing.sealed ? "X\r" : "" ) + c_attachment_prefix + "\r" + stored + "\r" + ( sealing.sealed ? sent.substring( 2 ) : body );

   var pending = { me: ciyam.username, text: kept, typed: text, after: later_start_point( g_start_point, drawn_start_point( ) ),
    edit: editing, room: room, attachment: attachment, reply: reply };

   var timed_out = false;

   // NOTE: No answer at all - the network gone, say - calls nothing back and sets no error ("fetch( )" in "ciyam.js"), so it is told
   // by this staying false (found by review, 2026-11-13: the message went from the box as if sent).
   var answered = false;

   // NOTE: Through the queue like every other request (ISS-005) - a send outside it could
   // overlap a poll, and "ciyam.js" keeps one callback per instance, so the send's reply
   // could go to the poll's callback and the message not show until the next poll. In the
   // queue it waits only for the request in flight: a poll queues its next step only after
   // the one before has answered, so the send goes ahead of it.
   await serialised( function( )
   {
      return ciyam.create_message( room, options, function( response )
      {
         answered = true;

         if( is_timeout_response( response ) )
         {
            failed = true;
            timed_out = true;

            return;
         }

         if( is_error_response( response ) )
         {
            failed = true;

            show_alert( error_text( response ), "is-error" );

            return;
         }

         // NOTE: The user has gone to another room meanwhile - this one's members and messages not drawn there (found by review).
         if( room !== g_room )
            return;

         var result = parse_fetch_response( response );

         // NOTE: No one named where the node was too busy to say what is new ("watch_timeouts( )") - those shown stay.
         if( result.members.length > 0 )
         {
            g_members = apply_presence( result.members );

            render_members( );
         }

         // NOTE: An edit rewrites an existing line, so the whole thread is
         // reloaded rather than appended to.
         if( was_edit )
            load_messages( "from=0", true );
         else
         {
            append_messages( result.messages );

            apply_pinned( result.pinned );

            // NOTE: The start point not moved past it - the answer carries only the message sent, so another's said just before would
            // be passed over, never read (2026-12-12). The next poll reads it again, and what is drawn already is not drawn twice.
         }
      } );
   } );

   // NOTE: As the open room allows - which may be another by now, locked or for reactions only (found by review, 2026-11-13).
   input.disabled = false;

   apply_posting_rules( );

   settle_composer( input );

   if( ciyam.error !== "" )
   {
      failed = true;

      show_alert( ciyam.error, "is-error" );
   }
   else if( !answered )
   {
      failed = true;

      show_alert( "Your message wasn't sent - the node didn't answer. Check the connection, then send it again.", "is-error" );
   }

   // NOTE: Not put back in another room's box, to be sent there by mistake - said instead; one that timed out may have arrived, so
   // it is said to be checked there before being sent again (found by review, 2026-11-13).
   if( failed && ( room !== g_room ) )
   {
      var unsent = ( ( text === "" ) && ( attachment !== null ) ) ? attachment.name : room_key_masked( text );

      show_alert( ( timed_out ? "Your message in the room you left may not have been sent - check there before sending it again: "
       : "Your message in the room you left wasn't sent: " ) + "\u201C" + unsent + "\u201D", "is-error" );

      return;
   }

   // NOTE: A message the server refused goes back into the box - it was cleared on sending,
   // and was otherwise simply lost. An edit stays an edit, to be tried again. One that timed
   // out goes back too, until the re-read after the time-out says whether it was sent.
   if( failed )
   {
      if( ( reply !== null ) && ( g_reply === null ) )
      {
         g_reply = reply;

         render_reply( );
      }

      if( ( typed !== null ) && g_composer_codes )
      {
         input.value = typed;

         on_composer_input( );
      }
      else
         set_composer_message( text );

      if( timed_out )
      {
         g_uncertain_send = pending;

         show_alert( "The server did not answer in time - your message may have been sent. Checking…", "is-info" );

         document.getElementById( "chat_alert" ).dataset.resync = "1";
      }

      return;
   }

   update_composer_count( );

   attachment_sent( attachment );

   if( was_edit )
      restore_edit_draft( );

   do_cancel_edit( );
}

// NOTE: The composer grows with what is typed - wrapped or broken over lines - up to five
// lines, and scrolls beyond that. The row keeps the Send button at the bottom, so the box
// grows upwards as the thread gives way; a thread that was at its latest message stays there.
const c_composer_max_lines = 5;

function resize_composer( )
{
   var input = document.getElementById( "composer_input" );
   var list = document.getElementById( "message_list" );

   var at_end = ( list.scrollTop + list.clientHeight >= list.scrollHeight - 40 );

   input.style.height = "auto";

   var style = getComputedStyle( input );

   var borders = parseFloat( style.borderTopWidth ) + parseFloat( style.borderBottomWidth );
   var padding = parseFloat( style.paddingTop ) + parseFloat( style.paddingBottom );

   var tallest = Math.ceil( ( parseFloat( style.lineHeight ) * c_composer_max_lines ) + padding + borders );

   var wanted = input.scrollHeight + borders;

   input.style.height = Math.min( wanted, tallest ) + "px";
   input.style.overflowY = ( wanted > tallest ) ? "auto" : "hidden";

   // NOTE: The copy behind follows - a new width re-wraps it, and a scroll bar takes from its width as from the box's.
   render_composer_mirror( );

   if( at_end )
      list.scrollTop = list.scrollHeight;
}

// NOTE: The count appears as a message nears the server's limit, and past it turns red and
// holds the Send button - better than the server's "Maximum size for 'irc_...' items" after
// the fact. Counted in bytes, as the server counts - see "message_bytes( )".
const c_count_from_bytes = 2000;

function message_too_long( )
{
   return message_bytes( reply_text( reply_to_now( ), composer_message( ) ) ) > c_max_message_bytes;
}

function update_composer_count( )
{
   var input = document.getElementById( "composer_input" );
   var count = document.getElementById( "composer_count" );

   // NOTE: As it is sent - the formatting as its escapes, which count towards the limit.
   var bytes = message_bytes( reply_text( reply_to_now( ), composer_message( ) ) );

   var over = ( bytes > c_max_message_bytes );

   count.hidden = ( bytes < c_count_from_bytes );
   count.classList.toggle( "is-over", over );
   count.textContent = bytes + " / " + c_max_message_bytes + ( over ? " - too long" : "" );

   document.getElementById( "composer_send" ).disabled = over || input.disabled;
}

// NOTE: Typing - "insertText" and the like - joins a burst in the undo; a paste, an emoji or a message put in is a step of its own.
const c_typing_input = /^(insertText|insertCompositionText|insertReplacementText|insertLineBreak|insertParagraph|delete)/;

function on_composer_input( event )
{
   var input = document.getElementById( "composer_input" );

   // NOTE: With Codes off the styles follow whatever changed in the words - typed, deleted, pasted or an emoji put in.
   sync_composer_chars( );

   if( !g_composer_codes )
   {
      var kind = ( event && c_typing_input.test( event.inputType || "" ) ) ? "type" : "other";

      g_composer_history = format_history_record( g_composer_history, g_composer_chars, input.selectionStart, input.selectionEnd, kind, Date.now( ) );
   }

   composer_refresh( );

   note_typing( );
}

// NOTE: The others in the room told this user is typing (2026-12-14) - the node told at most every few seconds while the box has
// words, and again once it is emptied ("typing_signal( )"); a post takes it back by itself. Not for an edit, which is no new
// message, nor for a private one - the room would learn of words that are not its (found by review).
function note_typing( )
{
   var input = document.getElementById( "composer_input" );

   if( ( g_room === "" ) || ( g_edit_unique !== "" ) || input.disabled || g_signing_out )
      return;

   var method = typing_signal( ( g_recipients.length > 0 ) ? "" : input.value, g_typing_sent_at, Date.now( ) );

   if( method === "" )
      return;

   g_typing_sent_at = ( method === "POST" ) ? Date.now( ) : 0;

   tell_typing( g_room, method );
}

// NOTE: The node told - "POST" typing in "room", "DELETE" no longer. Quiet, like polling, so it stays out of the console's log.
function tell_typing( room, method )
{
   g_in_poll = true;

   serialised( function( )
   {
      return ciyam.fetch( ciyam.get_cws_url( ) + "/typing?options=" + encodeURIComponent( "room=" + room ) + "&access=" + ciyam.access
       + "&device=" + ciyam.device + "&format=text&session=" + ciyam.sessid, method, function( ) { } );
   } );

   g_in_poll = false;
}

// NOTE: Who else is typing in the open room - from its member line ("typing_text( )"). Shown after the last message, where the
// next will appear ("data-typing", drawn by the list's own style, so it moves down as messages are added), and kept in view if
// the list was at its end; told to a screen reader too ("typing_line").
function show_typing( )
{
   var list = document.getElementById( "message_list" );

   var text = typing_text( g_typing_members, ciyam.username );

   if( text === ( list.dataset.typing || "" ) )
      return;

   var at_end = ( list.scrollTop + list.clientHeight >= list.scrollHeight - 40 );

   if( text === "" )
      delete list.dataset.typing;
   else
      list.dataset.typing = text;

   if( at_end )
      list.scrollTop = list.scrollHeight;

   document.getElementById( "typing_line" ).textContent = text;
}

function composer_refresh( )
{
   resize_composer( );
   update_composer_count( );
   update_emoji_suggest( );
   update_announcement_preview( );
   update_format_preview( );
}

function begin_edit( unique, text, is_private )
{
   var input = document.getElementById( "composer_input" );

   if( g_attachment !== null )
   {
      show_alert( "Send or remove the file first, then edit.", "is-error", true );

      return;
   }

   if( voice_is_recording( ) )
   {
      show_alert( "Finish the recording first.", "is-error", true );

      return;
   }

   // NOTE: One with a file has its words edited, the file kept (2026-12-15) - a sealed one as it was opened here.
   var attachment = attachment_of( text );
   var edit_attachment = null;

   if( attachment !== null )
   {
      var details = ( attachment.sealed === "" ) ? attachment : attachment_details( chat_opened_text( attachment.sealed ) );

      if( details === null )
      {
         show_alert( "That message can't be edited here - it isn't readable with your keys.", "is-error", true );

         return;
      }

      edit_attachment = { stored: attachment.stored, size: details.size, name: details.name };

      text = details.words;
   }

   // NOTE: An encrypted one is edited as it reads - its words as opened here ("chat_opened_text( )"), sealed again as it is sent
   // ("do_send( )"). One not opened here cannot be.
   if( ( attachment === null ) && ( message_prefix( text ) === "X" ) )
   {
      var opened = chat_opened_text( text );

      if( opened === null )
      {
         show_alert( "That message can't be edited here - it isn't readable with your keys.", "is-error", true );

         return;
      }

      text = opened;
   }

   // NOTE: What was in the box before, for Escape or Cancel edit to put back - kept from the first edit if one follows another.
   // Kept as it would be sent, so it comes back whether Codes is on or off by then.
   if( g_edit_unique === "" )
      g_edit_draft = composer_message( true );

   g_edit_unique = unique;
   g_edit_private = !!is_private;
   g_edit_attachment = edit_attachment;

   // NOTE: A reply is edited without its stamp, and stays one.
   var replied = reply_of( text );

   g_edit_reply = ( replied !== null ) ? replied.unique : "";

   text = reply_words( text );

   // NOTE: Its formatting in the box, or the console's shorthand with Codes on - never an escape.
   set_composer_message( text );

   g_edit_original = composer_message( );

   input.focus( );

   document.getElementById( "composer_cancel_edit" ).hidden = false;

   render_composer( );
}

// NOTE: The newest of the person's own messages in the conversation, into the box to edit ("last_editable( )") - true if
// there was one.
function edit_last_message( )
{
   var rows = Array.from( document.querySelectorAll( "#message_list > [data-unique]" ) ).map( function( row )
   {
      var edit = row.querySelector( ".chat-message-edit" );

      return { unique: row.dataset.unique, editable: ( edit !== null ) && !edit.hidden, text: edit ? edit.dataset.text : "",
       private: !!edit && ( edit.dataset.private === "1" ) };
   } );

   var last = last_editable( rows );

   if( last === null )
      return false;

   begin_edit( last.unique, last.text, last.private );

   return true;
}

// NOTE: An edit sent - what was in the box before it comes back, as in Element, unless something is in the box by now.
function restore_edit_draft( )
{
   var input = document.getElementById( "composer_input" );

   if( ( g_edit_draft === "" ) || ( input.value !== "" ) )
      return;

   set_composer_message( g_edit_draft );
}

// NOTE: Escape, or Cancel edit - the edit dropped and the box as it was before it (2026-10-15: as Element does).
function do_abandon_edit( )
{
   var input = document.getElementById( "composer_input" );

   set_composer_message( g_edit_draft );

   do_cancel_edit( );

   input.focus( );
}

function do_cancel_edit( )
{
   g_edit_unique = "";
   g_edit_private = false;
   g_edit_attachment = null;
   g_edit_draft = "";
   g_edit_original = "";
   g_edit_reply = "";

   document.getElementById( "composer_cancel_edit" ).hidden = true;

   render_composer( );
}

// NOTE: The hint goes once it has been acted on - and only that hint, not whatever else the
// alert bar might be saying by then.
function show_scope_hint( text )
{
   show_alert( text, "is-info" );

   document.getElementById( "chat_alert" ).dataset.scopeHint = "1";
}

function clear_scope_hint( )
{
   var alert = document.getElementById( "chat_alert" );

   if( !alert.hidden && ( alert.dataset.scopeHint === "1" ) )
      do_dismiss_alert( );

   alert.dataset.scopeHint = "";
}

function add_recipient( name )
{
   if( ( name === "" ) || ( name === ciyam.username ) )
      return;

   clear_scope_hint( );

   if( g_recipients.indexOf( name ) < 0 )
      g_recipients.push( name );

   render_composer( );

   // NOTE: Private now - any typing said to the room taken back ("note_typing( )").
   note_typing( );
}

function remove_recipient( name )
{
   var pos = g_recipients.indexOf( name );

   if( pos >= 0 )
      g_recipients.splice( pos, 1 );

   render_composer( );

   // NOTE: The name's remove button has just gone with the redraw - the focus would be lost.
   document.getElementById( "composer_input" ).focus( );
}

// NOTE: The "+" by the message box (the UI review, 2026-12-03) - what was under the box, each shown as its own button would have
// been ("render_composer( )" keeps those, out of sight, as the record of what can be done here).
function do_toggle_composer_more( force )
{
   var menu = document.getElementById( "composer_more_menu" );
   var button = document.getElementById( "composer_more" );
   var open = ( typeof force === "boolean" ) ? force : menu.hidden;

   if( open && button.disabled )
      open = false;

   if( open )
   {
      var scope = document.getElementById( "composer_scope" );
      var item = document.getElementById( "more_private" );

      item.hidden = scope.hidden;
      item.dataset.scope = ( g_recipients.length > 0 ) ? "everyone" : "private";

      document.getElementById( "more_private_text" ).textContent = ( g_recipients.length > 0 ) ? "Send to everyone" : "Private message…";

      document.getElementById( "more_scan" ).hidden = document.getElementById( "composer_scan" ).hidden;
      document.getElementById( "more_attach" ).hidden = ( g_recipients.length > 0 );
      document.getElementById( "more_codes" ).setAttribute( "aria-checked", document.getElementById( "composer_codes" ).checked ? "true" : "false" );
   }

   menu.hidden = !open;
   button.setAttribute( "aria-expanded", open ? "true" : "false" );

   if( open )
   {
      var first = menu.querySelector( "button:not([hidden])" );

      if( first !== null )
         first.focus( );
   }
}

function do_composer_more( choice )
{
   do_toggle_composer_more( false );

   if( choice === "attach" )
      do_attach_choose( );
   else if( choice === "private" )
      do_toggle_scope( );
   else if( choice === "scan" )
      do_open_scan_dialog( );
   else if( choice === "format" )
   {
      show_alert( "Select words in your message, and the format bar appears - bold, italics, colours and more.", "is-info" );

      document.getElementById( "composer_input" ).focus( );
   }
   else if( choice === "codes" )
   {
      var codes = document.getElementById( "composer_codes" );

      codes.checked = !codes.checked;

      do_toggle_codes( codes.checked );
   }
}

function do_toggle_scope( )
{
   // NOTE: Back to everyone - the next thing is typing, so the message box has the focus.
   if( g_recipients.length > 0 )
   {
      g_recipients = [ ];

      render_composer( );

      document.getElementById( "composer_input" ).focus( );

      return;
   }

   // NOTE: The members are in Room Details, out of sight until opened.
   if( open_drawer( ) !== "details" )
      set_drawer( "details", false );

   show_scope_hint( window.matchMedia( c_details_width_query ).matches ? "Pick members to send to privately."
    : "Pick members from the list on the right to send privately." );

   render_composer( );
}

function composer_can_record( )
{
   return ( g_edit_unique === "" ) && ( g_recipients.length === 0 ) && voice_possible( );
}

// NOTE: The key that records isn't said with a file attached, as one goes with each message.
function render_composer_faint( )
{
   var to = ( room_is_dm( ) ? dm_title( g_room_name, ciyam.username, g_displays ) : g_room_name ) || ( "#" + g_room );

   document.getElementById( "composer_input" ).placeholder = composer_faint( g_recipients, to,
    composer_can_record( ) && ( g_attachment === null ) && has_fine_pointer( ) );
}

function render_composer( )
{
   render_reply( );

   var row = document.getElementById( "recipient_row" );

   row.textContent = "";

   row.hidden = ( g_recipients.length === 0 );

   // NOTE: The whole message area says when what is typed is private - amber, "Private to",
   // "Send privately" - and says nothing extra when it is not. See "composer_mode( )".
   var mode = composer_mode( g_recipients, g_edit_unique !== "", g_edit_private );

   document.getElementById( "composer" ).classList.toggle( "is-private", mode.is_private );
   document.getElementById( "composer_private" ).hidden = !mode.is_private;
   document.getElementById( "composer_private_label" ).textContent = mode.label;

   // NOTE: Not while a private message is edited - who it is for can't change then, and Cancel edit is the way out.
   document.getElementById( "composer_private_cancel" ).hidden = ( g_edit_unique !== "" );
   // NOTE: Both labels, the screen width choosing - "Send privately" would squeeze the box on a
   // phone, so there it is "Send". The accessible name is always the full one.
   var send = document.getElementById( "composer_send" );

   send.textContent = "";

   var full = document.createElement( "span" );

   full.className = "chat-send-full";
   full.textContent = mode.send;

   var short = document.createElement( "span" );

   short.className = "chat-send-short";

   // NOTE: Send as an arrow on a phone, so the box keeps the width (2026-10-15); "Save edit" stays in words.
   if( mode.send_short === "Send" )
      short.appendChild( send_arrow( ) );
   else
      short.textContent = mode.send_short;

   send.classList.toggle( "is-arrow", mode.send_short === "Send" );

   send.appendChild( full );
   send.appendChild( short );

   send.setAttribute( "aria-label", mode.send );

   // NOTE: Scanning in an encrypted message from the offline device (2026-11-01) - where a message can be encrypted, and not
   // while editing or sending privately, as it is posted for everyone (found by review).
   document.getElementById( "composer_scan" ).hidden = ( g_edit_unique !== "" ) || ( g_recipients.length > 0 )
    || !( ( chat_dm_other( ) !== "" ) || can_have_room_key( g_room, g_room_name ) );

   var template = document.getElementById( "tpl_recipient" );

   for( var i = 0; i < g_recipients.length; i++ )
   {
      var name = g_recipients[ i ];

      var node = template.content.cloneNode( true );

      node.querySelector( ".chat-recipient-name" ).textContent = name;

      var button = node.querySelector( "button" );

      button.dataset.name = name;

      button.addEventListener( "click", function( event )
      {
         remove_recipient( event.currentTarget.dataset.name );
      } );

      row.appendChild( node );
   }

   // NOTE: The button to record (2026-12-31) - shown only while the box is empty ("chat.css").
   document.getElementById( "composer_record" ).hidden = !composer_can_record( );

   render_composer_faint( );

   var scope = document.getElementById( "composer_scope" );

   scope.textContent = ( g_recipients.length > 0 ) ? "Send to everyone" : "Send to selected…";

   // NOTE: A direct message is private throughout - there is nobody else to leave out.
   scope.hidden = room_is_dm( );

   // NOTE: The recipients, or the room, may have changed who a preview is for.
   update_announcement_preview( );
   update_format_preview( );
}

// ====================================================================
// Polling
// ====================================================================

function start_polling( )
{
   stop_polling( );

   g_poll_timer = window.setInterval( poll, c_poll_interval );
}

function stop_polling( )
{
   if( g_poll_timer !== null )
   {
      window.clearInterval( g_poll_timer );

      g_poll_timer = null;
   }
}

// NOTE: Back to the window (its "focus") or the tab, the room read whole at once (2026-12-18 - until then at the next poll, and
// not on "focus" at all: a window shown behind another and clicked waited up to 30 seconds). After the poll going, if one is. Not
// again within a poll's time of the last, so moving between windows does not read it over and over. Nor while whole reads are held
// back after timing out ("g_whole_read_wait") - each time out is one nearer the three that end the session (found by review).
async function read_room_now( )
{
   if( ( g_poll_timer === null ) || ( g_room === "" ) || ( Date.now( ) - g_last_whole_read < c_poll_interval )
    || ( g_whole_read_wait > c_whole_read_every_ms ) )
      return;

   g_last_whole_read = 0;

   if( g_poll_busy )
      await g_poll_running;

   if( ( g_poll_timer !== null ) && ( g_last_whole_read === 0 ) )
      await poll( );
}

// NOTE: Hidden, the chat reads nothing - reading the open room marks it read, so others would see it seen while nobody is
// looking. With desktop notifications on it reads the room list alone, which counts without reading, every few polls (found
// by review, 2026-10-20 - hidden, nothing was ever notified). About every 15 seconds - by the clock, as a browser slows a tab long hidden
// to one poll a minute (found by review, 2026-12-23: every fifth poll was then five minutes).
// NOTE: In a call it reads the room list too, notifications on or not (2026-12-28) - the node ends a session that asks nothing for a
// minute, so a phone locked in a call lost its own, and its person showed as away to the others.
const c_hidden_read_ms = 14000;

var g_hidden_read_at = 0;

// NOTE: One poll at a time - one still going when the next is due is let finish rather than joined by another (found by review,
// 2026-11-13: on a slow node they ran over each other, the queue grew, and what the user did waited behind it).
var g_poll_busy = false;

// NOTE: The poll going now, for a sign out to wait on ("do_disconnect( )").
var g_poll_running = Promise.resolve( );

async function poll( )
{
   if( g_poll_busy )
      return;

   g_poll_busy = true;

   g_poll_running = poll_once( ).catch( function( ) { } );

   try
   {
      await g_poll_running;
   }
   finally
   {
      g_poll_busy = false;
   }
}

// NOTE: A poll goes no further once a sign out has begun - its next request went alongside the sign out's, two at once (ISS-005),
// for a session going (found by review, 2026-11-13; "sign_out_poll" checks it).
// NOTE: Nor while the node is lost ("reconnect.js") - each would only wait for no answer.
function poll_ended( )
{
   return g_signing_out || ( ciyam.sessid === "" ) || g_session_renewing || reconnect_lost( );
}

async function poll_once( )
{
   if( poll_ended( ) )
      return;

   if( document.hidden )
   {
      var in_call = ( g_call !== null ) || ( g_group_call !== null );

      if( ( Date.now( ) - g_hidden_read_at ) < c_hidden_read_ms )
         return;

      if( !in_call && ( !notify_is_on( ) || is_dialog_open( ) ) )
         return;

      g_hidden_read_at = Date.now( );

      g_in_poll = true;

      var listing = load_rooms( );

      g_in_poll = false;

      await listing;

      // NOTE: A call rings in a tab out of sight too - said by a notification ("chat_call.js").
      if( !poll_ended( ) )
         await call_watch( );

      return;
   }

   // NOTE: Polling while a dialog is open puts requests in front of whatever the user
   // is actually waiting for.
   if( is_dialog_open( ) )
      return;

   // NOTE: The open room before the list (2026-12-31) - the list draws the mark for a new message, and a node storing its rooms can hold up
   // each request after it for seconds, so in a call the mark was there long before the message. Refused, it is read again below.
   var read = chat_unseen( ) ? "" : await poll_open_room( true );

   if( poll_ended( ) )
      return;

   // NOTE: Awaited in turn rather than issued together - see the serialiser above. The
   // flag is only up while each request is queued, so nothing the user does in between is
   // mistaken for polling.
   g_in_poll = true;

   var rooms = load_rooms( );

   g_in_poll = false;

   await rooms;

   if( poll_ended( ) )
      return;

   // NOTE: A member in a room without its key looks again once the owner's direct message has something new (2026-11-04:
   // the room accepted first, the key came a moment later and waited for the room to be opened again) - "chat_look_for_owner_key(
   // )". The owner's side sends as the room is opened or joined, and looks again here once the notes' room has something new.
   await chat_look_for_owner_key( true );

   if( poll_ended( ) )
      return;

   // NOTE: A call rung, answered or ended in a direct message - looked for in each whose counts have changed ("chat_call.js").
   await call_watch( );

   if( poll_ended( ) )
      return;

   // NOTE: A group call begun or ended in an encrypted room - looked for in each whose counts have changed ("chat_call_group.js").
   await group_call_watch( );

   if( poll_ended( ) )
      return;

   // NOTE: The open room out of sight ("chat_unseen( )") - what is new alone, left unread ("chat_call_tab.js").
   if( ( g_room !== "" ) && chat_unseen( ) )
   {
      await call_tab_chat_look( );

      return;
   }

   // NOTE: Or one that came as the list was being answered, which the list has then marked (found by review).
   var open = find_room( g_room );

   if( ( g_room !== read ) || ( ( open !== null ) && ( open.unread > 0 ) ) )
      await poll_open_room( false );

   if( poll_ended( ) )
      return;

   // NOTE: Now and then the room read whole again (suggested 2026-10-29) - a poll brings only new messages, so someone
   // else's reaction, edit or deletion on an older one waits for it ("append_messages( )" draws again only what changed).
   if( ( g_room !== "" ) && ( Date.now( ) - g_last_whole_read >= g_whole_read_wait ) )
   {
      // NOTE: Taken as it is sent - one that times out is not tried again at the next poll (found by review).
      g_last_whole_read = Date.now( );

      g_in_poll = true;

      var whole = load_messages( "from=" + c_with_deletes + "0", false, true );

      g_in_poll = false;

      await whole;
   }
}

// NOTE: What is new in the open room, read and drawn. The room if that is done with, else "" - "first" for the read a poll begins with, whose
// refusal is not said, as it is read again. A time-out is done with: another at once would be one nearer the three that lose the node.
async function poll_open_room( first )
{
   var room = g_room;

   if( room === "" )
      return "";

   var peeked = g_rooms_peeked[ room ] || 0;

   g_in_poll = true;

   // NOTE: "@" - with deleted messages, which the node otherwise leaves out (2026-12-12): one already drawn is said deleted only so.
   var messages = load_messages( "from=" + c_with_deletes + ( ( peeked > 0 ) ? peek_start_point( g_start_point ) : g_start_point ), false, false, first );

   g_in_poll = false;

   var answer = await messages;

   if( ( answer === "read" ) && ( g_rooms_peeked[ room ] === peeked ) )
      delete g_rooms_peeked[ room ];

   return ( answer === "refused" ) ? "" : room;
}

const c_whole_read_every_ms = 30000;
const c_whole_read_longest_ms = 240000;

// NOTE: Before a "from", a read with deleted messages - left out otherwise; a room opened is drawn without them.
const c_with_deletes = "@";

// NOTE: When the room was last read whole - opened, refreshed, or by "poll( )"; 0 to have the next poll read it whole.
var g_last_whole_read = 0;

// NOTE: How long until the next - twice as long after one that timed out, up to four minutes, back to half a minute once one answers:
// a long room is not to end the session, as three time-outs in a row do (ISS-020; found by review, 2026-10-29).
var g_whole_read_wait = c_whole_read_every_ms;

// NOTE: The button turns its icon while the refresh runs, and cannot be pressed again until
// it is done.
async function do_refresh( )
{
   var button = document.getElementById( "rail_refresh" );

   button.disabled = true;

   try
   {
      await load_rooms( );

      if( g_room !== "" )
         await load_messages( "from=0", true );
   }
   finally
   {
      button.disabled = false;
   }
}

function update_poll_label( )
{
   var label = document.getElementById( "rail_poll" );

   if( ( label === null ) || ( g_last_poll === 0 ) )
      return;

   var seconds = Math.round( ( Date.now( ) - g_last_poll ) / 1000 );

   // NOTE: After "Checked:" in Technical details (2026-12-03).
   label.textContent = seconds + "s ago";
}

// ====================================================================
// Console drawer
// ====================================================================

function do_toggle_console( )
{
   g_console_open = !g_console_open;

   var drawer = document.getElementById( "console_drawer" );

   drawer.hidden = !g_console_open;

   if( g_console_open && !g_console_loaded )
   {
      g_console_loaded = true;

      // NOTE: The console announces itself on the shared channel and is then handed this
      // session - see the handler in "chat.html".
      apps_console_frame_load( document.getElementById( "console_drawer" ), "console.html?embedded=1&source=" + encodeURIComponent( g_self ) );
   }
}

// NOTE: The same console in its own window, linked to this session the same way. More room
// than the drawer, and the conversation stays fully visible beside it.
function do_popout_console( )
{
   open_app_tab( c_tab_console, "console.html?source=" + encodeURIComponent( g_self ), ciyam.sessid );

   if( g_console_open )
      do_toggle_console( );
}

// NOTE: A console opened for one session must not carry on under the next, so signing out
// unloads the drawer's console and tells any others that the session has ended.
function unlink_consoles( )
{
   chat_channel.postMessage( String( g_self ) );

   g_console_loaded = false;

   apps_console_frame_unload( );
}

function install_request_log( )
{
   // NOTE: Polling and background reads are quiet, and left out - unless the console's "Log polling" is ticked.
   install_log_capture( ciyam, "chat", function( ) { return g_request_quiet && !is_logging_polling( ); }, record_request );

   g_log_channel = new BroadcastChannel( c_log_channel_name );

   g_log_channel.addEventListener( "message", function( event )
   {
      var data = event.data;

      if( ( data === null ) || ( typeof data !== "object" ) || ( data.owner !== String( g_self ) ) )
         return;

      if( data.kind === "replay" )
         g_log_channel.postMessage( { kind: "entries", owner: String( g_self ), viewer: data.viewer, entries: replay_entries( ) } );
      else if( data.kind === "request" )
         proxy_console_request( data );
   } );
}

// ====================================================================
// Time-outs (ISS-020)
// ====================================================================

// NOTE: The server gives up on a request after about 5.5 seconds, but may still finish it - and
// its late answer could reach the next request on the session. So after a time-out the
// chat sends one request only to absorb a late answer, then re-reads the room list and the
// open room whole, so nothing wrongly added stays on screen. A send that timed out may have
// been sent: the re-read says whether it was. Three time-outs in a row and the chat stops
// asking for a while - the server or the connection is in trouble. Agreed with 2026-09-28; it
// ended the session until 2026-12-25, and now waits for the node, still signed in ("reconnect.js").
var g_timeouts_in_row = 0;
var g_resyncing = false;
var g_uncertain_send = null;
var g_losing_contact = false;

// NOTE: How long before a request the node was too busy for is tried again ("busy_refusal_next( )"), each time it is - and how many
// refused in a row are not said, about a poll's. Storing its rooms can take a large node four seconds, and it waits over two before it refuses.
const c_busy_retry_ms = [ 400, 800 ];
const c_busy_unsaid = 3;

var g_busy_in_row = 0;

// NOTE: Every response passes here first, whatever asked for it - polls, sends, the linked
// console's requests. The callbacks are otherwise untouched.
function watch_timeouts( )
{
   [ "fetch", "post", "fetch_in_body" ].forEach( function( name )
   {
      var original = ciyam[ name ].bind( ciyam );

      ciyam[ name ] = async function( url, arg, callback )
      {
         var answer = null;

         var take = function( response ) { answer = response; };

         await original( url, arg, take );

         var next = ( name === "fetch" ) ? busy_refusal_next( answer, arg, String( url ) ) : "";

         var session = ciyam.sessid;

         // NOTE: A message, edit or reaction - or a room changed or left - refused as the node handled another (the server's "@irc_lock",
         // 2026-10-30), and anything refused as it stored its rooms (2026-12-29), is tried twice more after a moment - awaited here, so
         // the queue sends nothing else meanwhile (ISS-005); refused again, it is said as before.
         for( var i = 0; ( next === "again" ) && ( i < c_busy_retry_ms.length ); i++ )
         {
            await new Promise( function( done ) { window.setTimeout( done, c_busy_retry_ms[ i ] ); } );

            // NOTE: Signed out meanwhile, or in again - not that session's to ask any more (found by review).
            if( g_signing_out || ( ciyam.sessid !== session ) )
               break;

            var refusal = answer;

            answer = null;

            await original( url, arg, take );

            next = busy_refusal_next( answer, arg, String( url ) );

            // NOTE: A later try lost on the way - the refusal is said, so the words are not lost with it (found by review). Not tried
            // again, as it may have gone in.
            if( answer === null )
               answer = refusal;
         }

         // NOTE: The message is in the room - the next poll draws it.
         if( next === "sent" )
            answer = "";

         // NOTE: No answer - the request failed - is passed on as before: not at all.
         if( answer === null )
            return;

         note_response( answer );

         // NOTE: Caught and logged as "ciyam.fetch( )" did when it ran the callback itself - an error in one is not the caller's
         // (found by review).
         try
         {
            if( callback )
               callback( answer );
         }
         catch( e )
         {
            console.error( "Error fetching data: ", e );
         }
      };
   } );
}

function note_response( response )
{
   g_busy_in_row = is_busy_refusal( response ) ? ( g_busy_in_row + 1 ) : 0;

   if( is_timeout_response( response ) )
      note_timeout( );
   else if( typeof response === "string" )
      g_timeouts_in_row = 0;
}

// NOTE: A read the node was too busy for (2026-12-29) - the next poll asks again, so it is said only where the person waits for it, or
// once it goes on. False for any other answer.
function busy_passed_over( response, waited_for )
{
   var busy = is_busy_refusal( response );

   if( busy && ( waited_for || ( g_busy_in_row > c_busy_unsaid ) ) )
      show_alert( "The node is busy - trying again…", "is-info", true );

   return busy;
}

function note_timeout( )
{
   // NOTE: Not while signing in or out - signing out makes a request of its own, and its
   // time-out must not start the sign out again; nor catch up while it waits, which queued requests to go alongside it (found
   // by review, 2026-11-13).
   if( g_losing_contact || g_signing_out || ( ciyam.sessid === "" ) )
      return;

   ++g_timeouts_in_row;

   if( g_timeouts_in_row >= c_max_timeouts_in_row )
   {
      lose_contact( );

      return;
   }

   if( g_resyncing )
      return;

   g_resyncing = true;

   show_alert( "The server was slow to answer - catching up…", "is-info" );

   document.getElementById( "chat_alert" ).dataset.resync = "1";

   // NOTE: After the request in hand has finished, so the resync joins the queue behind it.
   window.setTimeout( resync_after_timeout, 0 );
}

function resync_after_timeout( )
{
   if( !g_resyncing || g_signing_out )
      return;

   // NOTE: Its answer is thrown away - if a late one is coming, this is where it lands.
   g_in_poll = true;

   var drain = serialised( function( )
   {
      return ciyam.fetch_messages( c_lobby_room, "", function( ) { } );
   } );

   g_in_poll = false;

   // NOTE: Each step not taken once a sign out has begun (found by review, 2026-11-13).
   drain
    .then( function( ) { if( !g_signing_out ) return load_rooms( ); } )
    .then( function( ) { if( !g_signing_out && ( g_room !== "" ) ) return load_messages( "from=0", true ); } )
    .then( function( )
    {
       // NOTE: The Admin room read whole again, for the invitations and announcements.
       if( !g_signing_out && !ciyam.is_admin && ( g_invite_messages.length > 0 ) )
          check_invitations( true );
    } )
    .then( finish_resync, finish_resync );
}

function finish_resync( )
{
   if( !g_resyncing )
      return;

   g_resyncing = false;

   if( g_uncertain_send !== null )
   {
      resolve_uncertain_send( );

      return;
   }

   var alert = document.getElementById( "chat_alert" );

   if( !alert.hidden && ( alert.dataset.resync === "1" ) )
      do_dismiss_alert( );
}

// NOTE: Whether a send that timed out reached the room, from the room just re-read whole.
function resolve_uncertain_send( )
{
   var pending = g_uncertain_send;

   g_uncertain_send = null;

   if( pending.room !== g_room )
   {
      show_alert( "The server did not answer in time - check whether your message arrived before sending it again.", "is-info" );

      return;
   }

   var rows = Array.from( document.querySelectorAll( "#message_list > .chat-message" ) ).map( function( row )
   {
      return {
         unique: row.dataset.unique,
         sender: row.dataset.sender || "",
         text: row.querySelector( ".chat-message-body" ).dataset.text || ""
      };
   } );

   if( arrived_after_timeout( rows, pending ) )
   {
      attachment_sent( pending.attachment );

      var input = document.getElementById( "composer_input" );

      if( composer_message( ) === pending.typed )
      {
         if( ( pending.reply !== null ) && ( g_reply === pending.reply ) )
            g_reply = null;

         render_reply( );

         clear_composer( );

         on_composer_input( );
      }

      if( pending.edit )
      {
         restore_edit_draft( );

         do_cancel_edit( );
      }

      show_alert( "Your message was sent after all - no need to send it again.", "is-info" );
   }
   else
      show_alert( "Your message was not sent - it is back in the box to send again.", "is-info" );
}

async function lose_contact( )
{
   g_losing_contact = true;
   g_resyncing = false;

   if( document.getElementById( "chat_alert" ).dataset.resync === "1" )
      do_dismiss_alert( );

   try
   {
      await reconnect_wait( contact_found );
   }
   finally
   {
      g_losing_contact = false;
      g_timeouts_in_row = 0;
   }
}

// NOTE: Whether the node answers for the session - any answer but too slow or too busy.
async function contact_found( )
{
   // NOTE: Being signed in again, which has the queue and may itself be waiting for this.
   if( g_session_renewing )
      return reconnect_answers( );

   var answer = null;

   g_in_poll = true;

   var asked = serialised( function( )
   {
      return ciyam.fetch_messages( c_lobby_room, "", function( response ) { answer = String( response ); } );
   } );

   g_in_poll = false;

   await asked;

   return ( answer !== null ) && !is_timeout_response( answer ) && !is_busy_refusal( answer );
}

// NOTE: The node found again ("reconnect.js") - the rooms and the open one read whole, as after a time-out, for what was missed.
function on_reconnected( )
{
   if( g_signing_out || g_chat_off || document.getElementById( "chat_view" ).hidden )
      return;

   g_resyncing = true;

   resync_after_timeout( );
}

var g_session_renewing = false;

// NOTE: The node no longer knows the session (2026-12-25) - signed in again where the page is, if it can be ("signin_renew( )"), so nothing
// typed is lost; otherwise signed out, the sign in saying why. In its turn, so nothing else is asked meanwhile.
async function session_over( )
{
   if( g_session_renewing || g_signing_out )
      return;

   g_session_renewing = true;

   try
   {
      var renewed = await serialised( function( ) { return signin_renew( ciyam.access, ciyam.sessid ); } );

      if( !renewed )
      {
         // NOTE: Not if its user signed out meanwhile.
         if( !g_signing_out && !document.getElementById( "chat_view" ).hidden )
            await do_disconnect( true );

         return;
      }

      // NOTE: The drawer's console was on the last session.
      if( g_console_open )
         do_toggle_console( );

      g_console_loaded = false;

      apps_console_frame_unload( );

      signin_keep_session( );

      apps_refresh( );

      on_reconnected( );
   }
   finally
   {
      g_session_renewing = false;
   }
}

// NOTE: A linked console shares this session, and the server keeps one command slot and one
// output file per access and device - so two requests in flight on the session at once can
// each receive the other's response (ISS-020). The console therefore sends its requests
// here, and they join this tab's queue like any other. Not logged as "chat": the console
// logs them itself, as its own.
function proxy_console_request( data )
{
   function reply( response )
   {
      g_log_channel.postMessage( { kind: "response", owner: String( g_self ), viewer: data.viewer, id: data.id, response: response } );
   }

   var methods = [ "GET", "PUT", "POST", "PATCH", "DELETE" ];

   if( ( ciyam.sessid === "" ) || ( typeof data.url !== "string" )
    || ( data.url.indexOf( ciyam.get_cws_url( ) ) !== 0 ) || ( methods.indexOf( data.method ) < 0 ) )
   {
      reply( null );

      return;
   }

   serialised( function( )
   {
      return new Promise( function( resolve )
      {
         var answered = false;

         g_request_quiet = true;

         var pending = ciyam.fetch( data.url, data.method, function( response )
         {
            answered = true;

            reply( String( response ) );

            resolve( );
         } );

         g_request_quiet = false;

         pending.then( function( )
         {
            if( !answered )
            {
               reply( null );

               resolve( );
            }
         } );
      } );
   } );
}

function log_session_only( )
{
   try
   {
      return parse_prefs( localStorage.getItem( c_console_prefs_key ) ).log_session_only;
   }
   catch( e )
   {
      return c_console_prefs.log_session_only;
   }
}

// NOTE: The "Log current session only" preference is set in the console. With it on, a
// console that links is sent only this session's requests - never an earlier account's.
function replay_entries( )
{
   if( !log_session_only( ) )
      return g_request_log;

   return g_request_log.filter( function( entry ) { return entry.session === g_session_seq; } );
}

function end_log_session( )
{
   ++g_session_seq;

   if( log_session_only( ) )
      g_request_log = [ ];
}

function record_request( entry )
{
   entry.id = ++g_request_log_id;
   entry.session = g_session_seq;

   g_request_log.push( entry );

   if( g_request_log.length > c_console_log_capacity )
      g_request_log.shift( );

   if( g_log_channel !== null )
      g_log_channel.postMessage( { kind: "entry", owner: String( g_self ), entry: entry } );
}

// ====================================================================
// Status
// ====================================================================

function is_dialog_open( )
{
   var dialogs = document.querySelectorAll( ".chat-scrim" );

   for( var i = 0; i < dialogs.length; i++ )
   {
      if( !dialogs[ i ].hidden )
         return true;
   }

   return false;
}

const c_passing_alert_ms = 6000;

var g_alert_timer = null;

// NOTE: "from_loading" marks an error raised by loading rooms or messages. The next load
// that succeeds clears it - "IRC not available" was seen to stay up after IRC had come back and
// the rooms had appeared. Errors from something the user did stay until dismissed.
function show_alert( text, kind, from_loading )
{
   var alert = document.getElementById( "chat_alert" );

   if( g_alert_timer !== null )
   {
      window.clearTimeout( g_alert_timer );

      g_alert_timer = null;
   }

   document.getElementById( "chat_alert_text" ).textContent = text;

   alert.className = "chat-alert " + ( kind || "is-error" );
   alert.dataset.room = g_room;
   alert.dataset.fromLoading = from_loading ? "1" : "";
   alert.dataset.scopeHint = "";
   alert.dataset.resync = "";
   alert.dataset.elsewhere = "";
   alert.hidden = false;
}

// NOTE: One that needs nothing done about it, such as a call having ended, goes by itself (2026-12-25) - unless another is
// shown in its place first.
function show_passing_alert( text, kind )
{
   show_alert( text, kind );

   g_alert_timer = window.setTimeout( function( )
   {
      g_alert_timer = null;

      do_dismiss_alert( );
   }, c_passing_alert_ms );
}

function clear_loading_alert( )
{
   var alert = document.getElementById( "chat_alert" );

   if( !alert.hidden && ( alert.dataset.fromLoading === "1" ) )
      alert.hidden = true;
}

function do_dismiss_alert( )
{
   document.getElementById( "chat_alert" ).hidden = true;
}

function set_error( id, text )
{
   var node = document.getElementById( id );

   if( node !== null )
      node.textContent = text;
}
