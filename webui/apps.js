// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: The app switcher, shared - the same in every app (2026-10-08). Its button is the CIYAM mark and
// the app's name ("CIYAM · Chat"); open, it lists every app, this one marked. Choosing another opens it in this tab,
// on the session kept for the tab (2026-10-09) - "Back" returns as it would anywhere. The button at a row's
// right, or ctrl or cmd and click, opens it in a new tab instead; an app already open in another tab on this session
// is gone to, so there are never two of one. Never "Back to", since any app may have opened any other. At its foot,
// who is signed in and "Sign out" (2026-10-10 - it was "Sign out of every app"), which reaches every tab on the
// session whichever app it is chosen in.
// On a phone it is a sheet from the bottom. Which apps, and the sign out message, are "switcher_apps( )" and
// "signed_out_message( )" in "chat_parse.js", with their tests.
//
// The page builds it with "apps_build( host, options )" and calls "apps_refresh( )" once signed in:
//
//   options.current        the app this is - "home", "chat", "account" or "console"
//   options.self           the page's id on the channel ("g_self"), for "?source=" to hand on its session
//   options.sign_out       the page's own sign out - it ends the session on the node and clears the page
//   options.signed_out     the page's own clearing, when another tab on the session signed out of every app - told true if the sign in
//                          says why itself ("reconnect.js")
//   options.from           optional - how the console names this page ("home", "accounts"; the chat by default)
//   options.unsent         optional - what leaving this page would lose ("Your message isn't sent yet."), or ""
//   options.page_left      optional - called with the id of a page on the session that has left (the console's)
//
// "apps_go( key, hash, event )" opens an app from elsewhere on the page by the same rules - Home's tiles.
//
// Needs "chat_parse.js" ("switcher_apps( )", "switcher_row( )", "switch_wants_new_tab( )", the session channel's
// messages, "open_app_tab( )", "user_initial( )", "sender_colour_index( )"), "signin.js" (the session kept for the
// tab) and the page's "ciyam". Its look is "apps.css".

const c_apps_phone_query = "(max-width: 760px)";

var g_apps_options = { };

var g_apps_session_channel = null;

// NOTE: The pages open in other tabs on this session, each with its app - as they answered or announced themselves,
// less those that have left since. So Home's tiles know as well as the panel does (found by review, 2026-10-09).
var g_apps_open_pages = { };

// NOTE: The session this page last announced itself on.
var g_apps_announced = "";

// NOTE: Where this page is leaving for, while it asks first about work not yet sent.
var g_apps_leaving = null;

function apps_element( tag, class_name, text )
{
   var element = document.createElement( tag );

   if( class_name )
      element.className = class_name;

   if( text !== undefined )
      element.textContent = text;

   return element;
}

function apps_svg( path, size, fill )
{
   var svg = document.createElementNS( "http://www.w3.org/2000/svg", "svg" );

   svg.setAttribute( "width", String( size ) );
   svg.setAttribute( "height", String( size ) );
   svg.setAttribute( "viewBox", "0 0 24 24" );
   svg.setAttribute( "aria-hidden", "true" );

   if( fill )
      svg.setAttribute( "fill", "currentColor" );
   else
   {
      svg.setAttribute( "fill", "none" );
      svg.setAttribute( "stroke", "currentColor" );
      svg.setAttribute( "stroke-width", "2" );
      svg.setAttribute( "stroke-linecap", "round" );
      svg.setAttribute( "stroke-linejoin", "round" );
   }

   var shape = document.createElementNS( "http://www.w3.org/2000/svg", "path" );

   shape.setAttribute( "d", path );

   svg.appendChild( shape );

   return svg;
}

const c_apps_icons = {
   home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
   chat: "M4 5h16v11H8l-4 4z",
   account: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M21 19v-1a4 4 0 0 0-3-3.9M16 5.1a3 3 0 0 1 0 5.8",
   console: "M4 6l5 5-5 5M12 18h8",
   chevron: "M6 9l6 6 6-6",
   tick: "M5 12l5 5L20 7",
   new_tab: "M14 4h6v6M20 4l-8 8M10 6H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5",
   go_tab: "M8 4h11a1 1 0 0 1 1 1v11M4 8h11a1 1 0 0 1 1 1v11H5a1 1 0 0 1-1-1z"
};

// NOTE: The node's mark as the tab's icon (2026-11-28), drawn on the 16 pixel grid so every edge lands on a pixel: the brackets
// 2 px at the edges, their arms 4 px, the dots 2 px. As (x, y, width, height, part) - "b" a bracket, "d" a dot.
const c_apps_favicon_rects = [ [ 0, 1, 2, 14, "b" ], [ 0, 1, 4, 2, "b" ], [ 0, 13, 4, 2, "b" ], [ 14, 1, 2, 14, "b" ],
 [ 12, 1, 4, 2, "b" ], [ 12, 13, 4, 2, "b" ], [ 7, 3, 2, 2, "d" ], [ 7, 7, 2, 2, "d" ], [ 7, 11, 2, 2, "d" ] ];

// NOTE: Built here rather than as a file - the node serves only the apps' own kinds of file - and with no request: an SVG that
// follows the system's light or dark (the tab bar does), and a PNG drawn from the same squares for a browser without SVG icons.
function apps_favicon( )
{
   if( document.querySelector( "link[rel='icon']" ) )
      return;

   var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' shape-rendering='crispEdges'><style>"
    + ".b{fill:#4a5063}.d{fill:#5b6cf6}@media (prefers-color-scheme:dark){.b{fill:#aab1c2}.d{fill:#8f9bff}}</style>";

   c_apps_favicon_rects.forEach( function( rect )
   {
      svg += "<rect class='" + rect[ 4 ] + "' x='" + rect[ 0 ] + "' y='" + rect[ 1 ] + "' width='" + rect[ 2 ] + "' height='" + rect[ 3 ] + "'/>";
   } );

   svg += "</svg>";

   var canvas = document.createElement( "canvas" );

   canvas.width = 32;
   canvas.height = 32;

   var context = canvas.getContext( "2d" );

   if( context )
   {
      c_apps_favicon_rects.forEach( function( rect )
      {
         context.fillStyle = ( rect[ 4 ] === "b" ) ? "#5d6478" : "#5b6cf6";
         context.fillRect( rect[ 0 ] * 2, rect[ 1 ] * 2, rect[ 2 ] * 2, rect[ 3 ] * 2 );
      } );

      var png = document.createElement( "link" );

      png.rel = "icon";
      png.type = "image/png";
      png.setAttribute( "sizes", "32x32" );
      png.href = canvas.toDataURL( "image/png" );

      document.head.appendChild( png );
   }

   var vector = document.createElement( "link" );

   vector.rel = "icon";
   vector.type = "image/svg+xml";
   vector.setAttribute( "sizes", "any" );
   vector.href = "data:image/svg+xml," + encodeURIComponent( svg );

   document.head.appendChild( vector );
}

function apps_build( host, options )
{
   g_apps_options = options || { };

   apps_favicon( );

   var wrap = apps_element( "div", "apps" );

   var trigger = apps_element( "button", "apps-trigger" );

   trigger.type = "button";
   trigger.id = "apps_trigger";
   trigger.setAttribute( "aria-haspopup", "true" );
   trigger.setAttribute( "aria-expanded", "false" );
   trigger.setAttribute( "aria-controls", "apps_panel" );
   trigger.title = "Switch to…";

   trigger.appendChild( signin_logo( "" ) );
   trigger.appendChild( apps_element( "span", "chat-wordmark apps-wordmark", "CIYAM" ) );
   trigger.appendChild( apps_element( "span", "apps-dot", "·" ) );

   var current = apps_element( "span", "apps-current", switcher_title( g_apps_options.current, false ) );

   current.id = "apps_current";

   trigger.appendChild( current );
   trigger.appendChild( apps_svg( c_apps_icons.chevron, 14 ) );

   trigger.addEventListener( "click", function( event )
   {
      event.stopPropagation( );

      if( document.getElementById( "apps_panel" ).hidden )
         apps_open( );
      else
         apps_close( );
   } );

   var scrim = apps_element( "div", "apps-scrim" );

   scrim.id = "apps_scrim";
   scrim.hidden = true;
   scrim.addEventListener( "click", apps_close );

   var panel = apps_element( "nav", "apps-panel" );

   panel.id = "apps_panel";
   panel.hidden = true;
   panel.setAttribute( "aria-label", "On this node" );

   panel.appendChild( apps_element( "span", "apps-heading", "On this node" ) );

   var list = apps_element( "div", "apps-list" );

   list.id = "apps_list";

   panel.appendChild( list );

   var hint = apps_element( "span", "apps-hint" );

   hint.appendChild( apps_svg( c_apps_icons.new_tab, 14 ) );
   hint.appendChild( apps_element( "span", "", "New tab - or ctrl / cmd and click" ) );

   panel.appendChild( hint );

   var leave = apps_element( "div", "apps-leave" );

   leave.id = "apps_leave";
   leave.hidden = true;
   leave.setAttribute( "role", "alert" );

   var leave_text = apps_element( "span", "" );

   leave_text.id = "apps_leave_text";

   var leave_actions = apps_element( "div", "apps-leave-actions" );

   var stay = apps_element( "button", "chat-btn", "Stay" );

   stay.type = "button";
   stay.id = "apps_stay";
   stay.addEventListener( "click", function( ) { apps_close( ); } );

   var go = apps_element( "button", "chat-btn chat-btn--primary", "Leave" );

   go.type = "button";
   go.id = "apps_leave_anyway";
   go.addEventListener( "click", function( )
   {
      var leaving = g_apps_leaving;

      apps_close( );

      if( leaving !== null )
         apps_leave_for( leaving.app, leaving.hash );
   } );

   leave_actions.appendChild( stay );
   leave_actions.appendChild( go );

   leave.appendChild( leave_text );
   leave.appendChild( leave_actions );

   panel.appendChild( leave );

   var foot = apps_element( "div", "apps-foot" );

   var avatar = apps_element( "span", "apps-avatar" );

   avatar.id = "apps_avatar";

   var who = apps_element( "span", "apps-who" );
   var name = apps_element( "span", "apps-name" );

   name.id = "apps_name";

   who.appendChild( name );
   who.appendChild( apps_element( "span", "apps-note", "Signed in across your node" ) );

   var sign_out = apps_element( "button", "chat-btn apps-sign-out", "Sign out" );

   sign_out.type = "button";
   sign_out.id = "apps_sign_out";
   sign_out.addEventListener( "click", apps_sign_out_everywhere );

   foot.appendChild( avatar );
   foot.appendChild( who );
   foot.appendChild( sign_out );

   panel.appendChild( foot );

   wrap.appendChild( trigger );
   wrap.appendChild( scrim );
   wrap.appendChild( panel );

   host.replaceChildren( wrap );

   panel.addEventListener( "click", function( event ) { event.stopPropagation( ); } );

   document.addEventListener( "click", function( ) { apps_close( ); } );

   document.addEventListener( "keydown", function( event )
   {
      if( ( event.key === "Escape" ) && !document.getElementById( "apps_panel" ).hidden )
      {
         apps_close( );

         document.getElementById( "apps_trigger" ).focus( );
      }
   } );

   apps_listen( );

   apps_refresh( );
}

// NOTE: The session's channel and the page's coming and going - the switcher's and the app rail's alike.
function apps_listen( )
{
   // NOTE: Another tab on this session signed out of every app - this one lets the session go too.
   if( ( g_apps_session_channel === null ) && ( typeof BroadcastChannel !== "undefined" ) )
   {
      g_apps_session_channel = new BroadcastChannel( c_session_channel_name );

      g_apps_session_channel.addEventListener( "message", function( event )
      {
         if( is_signed_out_here( event.data, ciyam, g_signin_by_itself !== null ) && g_apps_options.signed_out )
         {
            apps_close( );

            // NOTE: On a newer session than the one signed out of - the node still has it, so it is ended here.
            if( ( ciyam.sessid !== "" ) && ( event.data.sessid !== ciyam.sessid ) && g_apps_options.sign_out )
               g_apps_options.sign_out( );
            else
               g_apps_options.signed_out( );
         }
         else if( is_which_apps_here( event.data, ciyam.sessid ) )
            g_apps_session_channel.postMessage( app_open_message( ciyam.sessid, apps_open_as( ), apps_self( ) ) );
         else
         {
            var open = app_open_here( event.data, ciyam.sessid );
            var left = page_left_here( event.data, ciyam.sessid );

            if( ( open !== null ) && ( open.page !== apps_self( ) ) )
               g_apps_open_pages[ open.page ] = open.app;
            else if( left !== "" )
            {
               delete g_apps_open_pages[ left ];

               if( g_apps_options.page_left )
                  g_apps_options.page_left( left );
            }
            else
               return;

            var panel = document.getElementById( "apps_panel" );

            if( ( panel !== null ) && !panel.hidden )
               apps_render_list( );
         }
      } );
   }

   // NOTE: Leaving - another app in this tab, or the tab closed - every page on the session is told.
   window.addEventListener( "pagehide", function( )
   {
      if( ( g_apps_session_channel !== null ) && ( ciyam.sessid !== "" ) )
         g_apps_session_channel.postMessage( page_left_message( ciyam.sessid, apps_self( ) ) );

      g_apps_announced = "";
   } );

   // NOTE: Back to a page the browser kept as it was - its session may have ended since, in this tab or another. The
   // page loads again, and takes up the tab's session if there still is one.
   window.addEventListener( "pageshow", function( event )
   {
      if( !event.persisted || ( ciyam.sessid === "" ) )
         return;

      var kept = signin_kept_session( );

      if( ( kept === null ) || ( kept.sessid !== ciyam.sessid ) )
         window.location.reload( );
      else
         apps_refresh( );
   } );
}

function apps_is_phone( )
{
   return window.matchMedia( c_apps_phone_query ).matches;
}

// NOTE: Who is signed in decides the console's place - and once decided the accounts page's name, now "My account" for all.
function apps_refresh( )
{
   var current = document.getElementById( "apps_current" );
   var rail = document.getElementById( "apps_rail" );

   if( ( current === null ) && ( rail === null ) )
      return;

   var name = account_display_name( ciyam.username, ciyam.is_admin );

   if( current !== null )
   {
      current.textContent = switcher_title( g_apps_options.current, ciyam.is_admin );

      var avatar = document.getElementById( "apps_avatar" );

      avatar.textContent = user_initial( name );
      avatar.style.background = "var(--color-sender-" + sender_colour_index( name ) + ")";

      document.getElementById( "apps_name" ).textContent = name;
   }

   if( rail !== null )
   {
      apps_rail_refresh( name );

      own_name_load( );
   }

   // NOTE: Your picture in place of your initial, wherever it is shown (2026-12-01).
   own_picture_load( );

   apps_keys_ask( );

   device_name_send( );

   // NOTE: A call rings on every app's page (2026-12-21, "ring.js") - the chat rings for itself.
   if( ( g_apps_options.current !== "chat" ) && ( typeof ring_watch === "function" ) )
      ring_watch( );

   // NOTE: And new messages are told of (2026-12-23, "notify.js") - the chat tells of its own.
   if( ( g_apps_options.current !== "chat" ) && ( typeof notify_watch === "function" ) )
      notify_watch( );

   // NOTE: Technical details closed, with Copy.
   apps_tech_install( document );

   // NOTE: Signed in - this page says it is open, and asks which others are, once for each session.
   if( ( g_apps_session_channel !== null ) && ( ciyam.sessid !== "" ) && ( g_apps_announced !== ciyam.sessid ) )
   {
      g_apps_announced = ciyam.sessid;

      g_apps_open_pages = { };

      g_apps_session_channel.postMessage( app_open_message( ciyam.sessid, apps_open_as( ), apps_self( ) ) );
      g_apps_session_channel.postMessage( which_apps_message( ciyam.sessid ) );
   }
}

function apps_self( )
{
   return g_apps_options.self ? String( g_apps_options.self( ) ) : "";
}

// NOTE: What this page says it is to the others - a call's own tab (2026-12-24, "call_tab.js") not the chat, so that Chat chosen on another
// page opens there rather than going to the call.
function apps_open_as( )
{
   return call_tab_is_own( ) ? "call" : g_apps_options.current;
}

function apps_open_elsewhere( key )
{
   return Object.keys( g_apps_open_pages ).some( function( page ) { return g_apps_open_pages[ page ] === key; } );
}

function apps_open( )
{
   g_apps_open_pages = { };
   g_apps_leaving = null;

   document.getElementById( "apps_leave" ).hidden = true;

   apps_render_list( );

   apps_refresh( );

   document.getElementById( "apps_panel" ).hidden = false;
   document.getElementById( "apps_scrim" ).hidden = !apps_is_phone( );
   document.getElementById( "apps_trigger" ).setAttribute( "aria-expanded", "true" );

   // NOTE: Which apps are open in other tabs on this session - each answers, and its row then says so.
   if( ( g_apps_session_channel !== null ) && ( ciyam.sessid !== "" ) )
      g_apps_session_channel.postMessage( which_apps_message( ciyam.sessid ) );
}

function apps_render_list( )
{
   var list = document.getElementById( "apps_list" );

   list.replaceChildren( );

   switcher_apps( ciyam.is_admin, apps_is_phone( ), g_apps_options.current ).forEach( function( app )
   {
      var row_state = switcher_row( app, apps_open_elsewhere( app.key ) );

      var row = apps_element( "div", "apps-row" + ( app.current ? " is-current" : "" ) );

      row.dataset.key = app.key;

      var item = apps_element( "a", "apps-item" + ( app.current ? " is-current" : "" ) );

      // NOTE: The address a new tab needs - so the browser's own "Open in new tab" works too.
      item.href = apps_address( app, "" );
      item.dataset.key = app.key;

      var icon = apps_element( "span", "apps-icon apps-icon--" + app.key );

      icon.appendChild( apps_svg( c_apps_icons[ app.key ], 18 ) );

      var words = apps_element( "span", "apps-words" );

      words.appendChild( apps_element( "span", "apps-title", app.title ) );
      words.appendChild( apps_element( "span", "apps-item-note" + ( row_state.action === "go" ? " is-open" : "" ), row_state.note ) );

      item.appendChild( icon );
      item.appendChild( words );

      if( app.current )
         item.setAttribute( "aria-current", "page" );

      var choose = function( event )
      {
         event.preventDefault( );

         if( row_state.action === "current" )
            apps_close( );
         else if( ( row_state.action === "go" ) || switch_wants_new_tab( event ) )
         {
            apps_close( );

            apps_switch_to( app, "" );
         }
         else
            apps_go_here( app, "" );
      };

      item.addEventListener( "click", choose );

      // NOTE: The middle button - a new tab, on the session.
      item.addEventListener( "auxclick", function( event )
      {
         if( event.button === 1 )
            choose( event );
      } );

      row.appendChild( item );

      if( row_state.button === "" )
      {
         var tick = apps_element( "span", "apps-side is-tick" );

         tick.appendChild( apps_svg( c_apps_icons.tick, 16 ) );

         row.appendChild( tick );
      }
      else
      {
         var side = apps_element( "button", "apps-side" + ( row_state.button === "go" ? " is-go" : "" ) );

         side.type = "button";
         side.dataset.key = app.key;
         side.title = ( row_state.button === "go" ) ? "Go to its tab" : "Open in a new tab";
         side.setAttribute( "aria-label", row_state.label );
         side.appendChild( apps_svg( ( row_state.button === "go" ) ? c_apps_icons.go_tab : c_apps_icons.new_tab, 16 ) );

         side.addEventListener( "click", function( )
         {
            apps_close( );

            apps_switch_to( app, "" );
         } );

         row.appendChild( side );
      }

      list.appendChild( row );
   } );
}

function apps_close( )
{
   var panel = document.getElementById( "apps_panel" );

   if( ( panel === null ) || panel.hidden )
      return;

   panel.hidden = true;

   g_apps_leaving = null;

   document.getElementById( "apps_leave" ).hidden = true;
   document.getElementById( "apps_scrim" ).hidden = true;
   document.getElementById( "apps_trigger" ).setAttribute( "aria-expanded", "false" );
}

// NOTE: The address of an app opened in a new tab - "?source=" asks this page for the session.
// NOTE: An app's section as its address ends - "#people", given with or without its "#" (2026-12-07: Preferences, given without,
// opened "account.htmlpreferences").
function apps_hash( hash )
{
   return ( !hash || ( hash.charAt( 0 ) === "#" ) ) ? ( hash || "" ) : "#" + hash;
}

function apps_address( app, hash )
{
   var address = app.page + "?source=" + encodeURIComponent( apps_self( ) );

   if( ( app.key === "console" ) && g_apps_options.from )
      address += "&from=" + encodeURIComponent( g_apps_options.from );

   return address + apps_hash( hash );
}

// NOTE: In a new tab - or the tab it is already open in, on this session.
function apps_switch_to( app, hash )
{
   open_app_tab( app.tab, apps_address( app, hash ), ciyam.sessid );
}

// NOTE: The chat's page under this one, or null - this an app opened over it during a call (2026-12-24, "chat_call_over.js").
const c_apps_over_id = "apps_over";

function apps_under( )
{
   try
   {
      return ( ( window.frameElement !== null ) && ( window.frameElement.id === c_apps_over_id ) ) ? window.parent : null;
   }
   catch( e )
   {
      return null;
   }
}

// NOTE: In this tab - asking first, in the panel, if leaving would lose work not yet sent.
function apps_go_here( app, hash )
{
   // NOTE: A call going here would end with the page (2026-12-07) - the app opened over it instead (2026-12-24: offered in a new tab until
   // then), nothing here being lost.
   if( apps_kept_by_call( ) )
   {
      apps_close( );

      g_apps_options.over( app, apps_hash( hash ) );

      return;
   }

   var unsent = g_apps_options.unsent ? g_apps_options.unsent( ) : "";

   if( unsent === "" )
   {
      apps_close( );

      apps_leave_for( app, hash );

      return;
   }

   // NOTE: With the app rail there is no panel to ask in - the node's own dialog asks instead (2026-12-04).
   if( document.getElementById( "apps_panel" ) === null )
   {
      ask_dialog( { title: "Leave for " + app.title + "?", text: unsent, yes: "Leave", no: "Stay", focus: "no" } ).then( function( yes )
      {
         if( yes )
            apps_leave_for( app, hash );
      } );

      return;
   }

   if( document.getElementById( "apps_panel" ).hidden )
      apps_open( );

   g_apps_leaving = { app: app, hash: hash || "" };

   document.getElementById( "apps_leave_text" ).textContent = unsent + " Leave for " + app.title + " anyway?";
   document.getElementById( "apps_leave" ).hidden = false;
   document.getElementById( "apps_stay" ).focus( );
}

function apps_leave_for( app, hash )
{
   var under = apps_under( );

   // NOTE: Over the chat - the chat is there already. After this has returned, as it takes this page away.
   if( ( under !== null ) && ( app.key === "chat" ) )
   {
      under.setTimeout( under.call_over_close, 0, apps_hash( hash ) );

      return;
   }

   signin_keep_session( );

   // NOTE: The call over - this tab the app's own again, unless the chat has something not sent yet.
   if( ( under !== null ) && !under.chat_in_call( ) && ( under.unsent_work( ) === "" ) )
      under.location.href = app.page + apps_hash( hash );
   else
      window.location.href = app.page + apps_hash( hash );
}

function apps_kept_by_call( )
{
   return !!g_apps_options.over && !!g_apps_options.in_call && g_apps_options.in_call( );
}

// NOTE: An app opened from elsewhere on the page - Home's tiles - by the switcher's rules: this tab, unless the event
// asks for a new one, or the app is open in another tab already - that tab, as the panel does.
function apps_go( key, hash, event )
{
   var app = switcher_apps( ciyam.is_admin, false, g_apps_options.current ).filter( function( entry ) { return entry.key === key; } )[ 0 ];

   if( !app || app.current )
      return;

   // NOTE: During a call neither is gone to in another tab, though open there - the call would be left behind.
   var stays = apps_kept_by_call( ) || ( ( key === "chat" ) && ( apps_under( ) !== null ) );

   if( switch_wants_new_tab( event ) || ( !stays && apps_open_elsewhere( key ) ) )
      apps_switch_to( app, hash );
   else
      apps_go_here( app, hash );
}

// NOTE: Every tab on the session is told before the session ends, so none is left with one the node no longer has.
async function apps_sign_out_everywhere( )
{
   apps_close( );

   var under = apps_under( );

   // NOTE: Over the chat - that page signs out, ending its call, and takes this one away.
   if( under !== null )
   {
      under.setTimeout( under.apps_sign_out_everywhere, 0 );

      return;
   }

   signin_signing_out( );

   if( ( g_apps_session_channel !== null ) && ( ( ciyam.sessid !== "" ) || ( g_signin_by_itself !== null ) ) )
      g_apps_session_channel.postMessage( signed_out_message( ciyam ) );

   if( g_apps_options.sign_out )
      await g_apps_options.sign_out( );
}

// NOTE: The console drawer's frame is made the first time the console opens and removed when the session ends. An
// <iframe> with no "src" holds an "about:blank" with no doctype, which Firefox reports as a page in quirks mode
// (2026-10-10) - the frame now exists only while it holds the console.
function apps_console_frame_load( drawer, src )
{
   apps_console_frame_unload( );

   var frame = apps_element( "iframe", "chat-console-frame" );

   frame.id = "console_frame";
   frame.title = "Developer console";
   frame.src = src;

   drawer.appendChild( frame );
}

function apps_console_frame_unload( )
{
   var frame = document.getElementById( "console_frame" );

   if( frame !== null )
      frame.remove( );
}

// NOTE: The apps' own files kept in this browser, so switching apps asks the node nothing for them ("app_worker.js",
// 2026-11-17) - where the browser runs one: a secure page (HTTPS, or "localhost"). Elsewhere the apps load as they always have.
// "cws.app_worker" set to "off" in this browser's storage turns it off here, and lets go of what it kept - for working on the apps
// without a hard reload after each change (found by review, 2026-11-17).
const c_apps_worker_switch = "cws.app_worker";

function apps_keep_files( )
{
   if( ( typeof navigator === "undefined" ) || !navigator.serviceWorker || !window.isSecureContext )
      return;

   var off = false;

   try
   {
      off = ( localStorage.getItem( c_apps_worker_switch ) === "off" );
   }
   catch( e )
   {
      off = false;
   }

   if( off )
   {
      if( typeof signin_forget_kept_files === "function" )
         signin_forget_kept_files( );

      return;
   }

   navigator.serviceWorker.register( "app_worker.js" ).catch( function( ) { } );
}

apps_keep_files( );

// ====================================================================
// A page left open while the node's pages were updated (2026-12-31: a chat open for days was slow until it was refreshed, as it ran
// the scripts it had opened with). Asked every ten minutes while the page is seen, and as it is come back to: one small request, or
// the worker's own check. Said with a Refresh button, never refreshed by itself - and not during a call, which that would end.
// ====================================================================

const c_apps_newer_tick_ms = 15000;
const c_apps_newer_every_ms = 10 * 60 * 1000;

// NOTE: The most the worker is waited for - one just updated, or stopped by the browser, may never answer.
const c_apps_newer_wait_ms = 20000;

// NOTE: When each of the page's files last changed, as it was loaded, and those the node has been asked about - for a page the worker did
// not open; null for one it did.
var g_apps_newer_times = null;
var g_apps_newer_named = [ ];

var g_apps_newer_asked = Date.now( );
var g_apps_newer_asking = false;

// NOTE: What the node has that this page does not, and what has been dismissed - "" for nothing.
var g_apps_newer_found = "";
var g_apps_newer_dismissed = "";

// NOTE: What has been typed in, for a Refresh to ask about - not a search, which is nothing to lose.
var g_apps_newer_typed = [ ];

function apps_newer_files( )
{
   var loaded = performance.getEntriesByType( "resource" ).map( function( entry ) { return entry.name; } );

   return page_files( [ window.location.origin + window.location.pathname ].concat( loaded ), window.location.origin );
}

// NOTE: No more than the node answers for at once.
async function apps_newer_file_times( names )
{
   var times = { };

   for( var i = 0; i < names.length; i += 100 )
   {
      var response = await fetch( "/file-times?names=" + names.slice( i, i + 100 ).map( encodeURIComponent ).join( "," ), { cache: "no-store" } );

      // NOTE: Refused for now, so not an answer - the same names are asked for again (found by review: they were never watched). An older
      // node doesn't have the request at all, which is one.
      if( !response.ok && ( response.status !== 404 ) )
         throw new Error( "file times: " + response.status );

      if( response.ok )
         Object.assign( times, parse_file_times( await response.text( ) ) );
   }

   return times;
}

// NOTE: The times of files loaded since the last look - most of a page's scripts are, after the page itself (found by review: only those
// there at first were watched).
async function apps_newer_name_files( )
{
   var names = apps_newer_files( ).filter( function( name ) { return g_apps_newer_named.indexOf( name ) < 0; } );

   if( !names.length )
      return;

   var times = await apps_newer_file_times( names );

   g_apps_newer_named = g_apps_newer_named.concat( names );

   Object.assign( g_apps_newer_times, times );
}

// NOTE: What the worker says ("newer_than( )" in "app_worker.js") - null when there is none or it did not open this page, undefined when
// it doesn't answer.
function apps_newer_ask_worker( )
{
   var worker = navigator.serviceWorker ? navigator.serviceWorker.controller : null;

   if( !worker )
      return Promise.resolve( null );

   return new Promise( function( resolve )
   {
      var channel = new MessageChannel( );

      window.setTimeout( function( ) { resolve( undefined ); }, c_apps_newer_wait_ms );

      channel.port1.onmessage = function( event ) { resolve( event.data ); };

      worker.postMessage( { newer_than: apps_newer_files( ) }, [ channel.port2 ] );
   } );
}

async function apps_newer_ask( )
{
   g_apps_newer_asked = Date.now( );
   g_apps_newer_asking = true;

   try
   {
      var answer = undefined;

      if( g_apps_newer_times === null )
      {
         answer = await apps_newer_ask_worker( );

         // NOTE: Not opened by the worker, though it may have been taken on by one since - so it is the times from here on.
         if( answer === null )
            g_apps_newer_times = { };
      }

      if( g_apps_newer_times !== null )
      {
         answer = file_times_changed( g_apps_newer_times, await apps_newer_file_times( Object.keys( g_apps_newer_times ) ) );
      }

      // NOTE: No answer leaves what is known as it is - asked again next time.
      if( typeof answer === "string" )
         g_apps_newer_found = answer;

      // NOTE: Last, so that being refused doesn't lose what was found (found by review).
      if( g_apps_newer_times !== null )
         await apps_newer_name_files( );
   }
   catch( e )
   {
   }

   g_apps_newer_asking = false;

   apps_newer_show( );
}

function apps_newer_in_call( )
{
   return !!g_apps_options.in_call && g_apps_options.in_call( );
}

function apps_newer_in_dialog( )
{
   return Array.from( document.querySelectorAll( "[aria-modal='true']" ) ).some( function( box )
   {
      return box.getClientRects( ).length > 0;
   } );
}

// NOTE: Signed in already, but still being shown admin's PIN to write down - as the node is set up, or got back into with its words.
function apps_newer_in_setup( )
{
   return [ "setup_view", "recover_view" ].some( function( id )
   {
      var view = document.getElementById( id );

      return ( view !== null ) && !view.hidden;
   } );
}

// NOTE: Only once signed in - before then the page may be setting the node up, its twelve words shown once - and not over a dialog, which
// may show something once as well (found by review).
function apps_newer_show( )
{
   var bar = document.getElementById( "apps_newer" );

   var wanted = ( g_apps_newer_found !== "" ) && ( g_apps_newer_found !== g_apps_newer_dismissed ) && ( ciyam.sessid !== "" )
    && !apps_newer_in_setup( ) && !apps_newer_in_dialog( ) && !apps_newer_in_call( );

   if( !wanted )
   {
      if( bar !== null )
         bar.remove( );

      return;
   }

   if( bar !== null )
      return;

   bar = apps_element( "div", "apps-newer" );

   bar.id = "apps_newer";
   bar.setAttribute( "role", "status" );

   var refresh = apps_element( "button", "apps-newer-refresh", "Refresh" );

   refresh.type = "button";
   refresh.id = "apps_newer_refresh";
   refresh.addEventListener( "click", apps_newer_refresh );

   var dismiss = apps_element( "button", "apps-newer-dismiss", "\u2715" );

   dismiss.type = "button";
   dismiss.id = "apps_newer_dismiss";
   dismiss.title = "Not now";
   dismiss.setAttribute( "aria-label", "Not now" );
   dismiss.addEventListener( "click", function( )
   {
      g_apps_newer_dismissed = g_apps_newer_found;

      apps_newer_show( );
   } );

   bar.appendChild( apps_element( "span", "", "New version available" ) );
   bar.appendChild( refresh );
   bar.appendChild( dismiss );

   document.body.appendChild( bar );
}

// NOTE: What a refresh would lose - as leaving for another app would, or anything else typed that is still there.
function apps_newer_unsent( )
{
   var unsent = g_apps_options.unsent ? g_apps_options.unsent( ) : "";

   if( unsent !== "" )
      return unsent;

   var typed = g_apps_newer_typed.some( function( field )
   {
      return field.isConnected && ( field.value !== "" ) && ( field.getClientRects( ).length > 0 );
   } );

   return typed ? "What you have typed here may not be saved." : "";
}

async function apps_newer_refresh( )
{
   var refresh = document.getElementById( "apps_newer_refresh" );

   refresh.disabled = true;
   refresh.textContent = "Refreshing\u2026";

   // NOTE: The page loads from what the worker has, so that is brought up to date first - for a page it did not open, or if the node has
   // changed again since.
   await apps_newer_ask_worker( );

   // NOTE: Asked last, as more may have been typed, or a call begun or a dialog opened, while waiting (found by review).
   var unsent = apps_newer_unsent( );

   if( apps_newer_in_call( ) || apps_newer_in_dialog( )
    || ( ( unsent !== "" ) && !await ask_dialog( { title: "Refresh now?", text: unsent, yes: "Refresh", no: "Not yet", focus: "no" } ) ) )
   {
      refresh.disabled = false;
      refresh.textContent = "Refresh";

      apps_newer_show( );

      return;
   }

   signin_keep_session( );

   // NOTE: Back to where they are - the chat's room, which is not in its address otherwise.
   var here = g_apps_options.here ? g_apps_options.here( ) : "";

   if( here !== "" )
      history.replaceState( null, "", window.location.pathname + window.location.search + here );

   window.location.reload( );
}

function apps_newer_tick( )
{
   if( !document.hidden && !g_apps_newer_asking && ( Date.now( ) - g_apps_newer_asked >= c_apps_newer_every_ms ) )
   {
      apps_newer_ask( );

      return;
   }

   if( ( g_apps_newer_times !== null ) && !g_apps_newer_asking )
      apps_newer_name_files( ).catch( function( ) { } );

   apps_newer_show( );
}

// NOTE: Not for a page in another's frame (an app over the chat in a call, the console's drawer) - the page around it says so.
function apps_newer_start( )
{
   if( window.top !== window )
      return;

   window.addEventListener( "load", function( )
   {
      // NOTE: At once too - the worker opens a page with what it has, and finds out only then that the node has newer.
      apps_newer_ask( );

      window.setInterval( apps_newer_tick, c_apps_newer_tick_ms );

      document.addEventListener( "visibilitychange", apps_newer_tick );
   } );

   document.addEventListener( "input", function( event )
   {
      if( event.target.matches( "textarea, input:not( [type=search], [type=checkbox], [type=radio] )" )
       && ( g_apps_newer_typed.indexOf( event.target ) < 0 ) )
         g_apps_newer_typed.push( event.target );
   } );
}

apps_newer_start( );

// ====================================================================
// Your picture in every app (2026-12-01) - in place of your initial wherever it is shown: the chat's corner and its menu, the menu's
// foot on Home and My account, Home's card, the apps' panel. Drawn by the stylesheet ("apps.css": ".has-own-picture"), so each
// page's own drawing of the initial is left as it is. Read once a tab and kept for it ("cws.picture" - the picture itself, small:
// 256 by 256 at most), and kept again by My account as it is changed ("own_picture_keep_blob( )"). Fetched with the session - never
// the node's address in the page - with "fetch" itself, so no request of the page's is in the way of its answer (ISS-005).
// ====================================================================

const c_own_picture_key = "cws.picture";

var g_own_picture_asked = "";

function own_picture_show( data )
{
   var root = document.documentElement;

   if( data )
   {
      root.style.setProperty( "--own-picture", "url(\"" + data + "\")" );
      root.classList.add( "has-own-picture" );
   }
   else
   {
      root.style.removeProperty( "--own-picture" );
      root.classList.remove( "has-own-picture" );
   }
}

// NOTE: Kept for the tab, and shown - "data" the picture as a "data:" address, "" for none.
function own_picture_keep( data )
{
   try
   {
      sessionStorage.setItem( c_own_picture_key, JSON.stringify( { user: ciyam.username || "", data: data || "" } ) );
   }
   catch( e )
   {
   }

   own_picture_show( data );
}

// NOTE: "blob" the picture as read, or null for none.
function own_picture_keep_blob( blob )
{
   if( blob === null )
   {
      own_picture_keep( "" );

      return;
   }

   var reader = new FileReader( );
   var asked = ciyam.sessid;

   // NOTE: Not after signing out meanwhile - the picture would be shown again (found by review, 2026-12-02).
   reader.onload = function( )
   {
      if( ciyam.sessid === asked )
         own_picture_keep( String( reader.result || "" ) );
   };

   reader.readAsDataURL( blob );
}

// NOTE: Who is signed in told to the desktop app, for its window's title (2026-12-24) - "" for no one. An app from before doesn't ask.
function apps_desktop_user( name )
{
   var desktop = signin_desktop_app( );

   if( ( desktop !== null ) && ( typeof desktop.user === "function" ) )
      desktop.user( name );
}

// NOTE: Whether the desktop app shows how many messages wait, in its tray (2026-12-26) - one from before doesn't, nor a browser.
function apps_desktop_counts( )
{
   var desktop = signin_desktop_app( );

   return ( desktop !== null ) && ( typeof desktop.unread === "function" );
}

function apps_desktop_unread( count )
{
   if( apps_desktop_counts( ) )
      signin_desktop_app( ).unread( count );
}

// NOTE: Signing out ("signin_forget_session( )") - nothing of it left for whoever signs in next.
function own_picture_forget( )
{
   g_own_picture_asked = "";

   apps_desktop_user( "" );

   try
   {
      sessionStorage.removeItem( c_own_picture_key );
   }
   catch( e )
   {
   }

   own_picture_show( "" );

   pictures_forget( );
   displays_forget( );

   // NOTE: And the rail's badges as last filled ("apps_badges_kept( )").
   try
   {
      sessionStorage.removeItem( c_own_name_key );
      sessionStorage.removeItem( c_apps_badges_key );
   }
   catch( e )
   {
   }
}

// NOTE: This device named on the node for what its browser says it is (2026-12-06, "device_kind( )") - so Devices in My account says
// which is which, wherever it is read. Sent once for each device and name, then kept here so it isn't sent again.
const c_device_named_prefix = "cws.device_named@";

// NOTE: Asked once a session at most - a node without device names is not asked again with each refresh (found by review).
var g_device_name_asked = "";

async function device_name_send( )
{
   if( ( ciyam.sessid === "" ) || ( typeof device_kind !== "function" ) || ( g_device_name_asked === ciyam.sessid ) )
      return;

   g_device_name_asked = ciyam.sessid;

   var name = device_kind( navigator.userAgent );
   var key = c_device_named_prefix + ciyam.device;

   try
   {
      if( ( name === "" ) || ( localStorage.getItem( key ) === name ) )
         return;
   }
   catch( e )
   {
      return;
   }

   var query = "access=" + ciyam.access + "&device=" + ciyam.device + "&session=" + ciyam.sessid + "&format=text&options="
    + encodeURIComponent( "name=" + name );

   try
   {
      var answer = await fetch( ciyam.get_cws_url( ) + "/devices/" + encodeURIComponent( ciyam.device ) + "?" + query, { method: "PATCH" } );
      var said = answer.ok ? await answer.text( ) : "";

      // NOTE: Only once the node has it - a node without device names (before 2026-12-06) is asked again next time.
      if( answer.ok && !is_error_response( said ) )
         localStorage.setItem( key, name );
   }
   catch( e )
   {
   }
}

async function own_picture_load( )
{
   if( ( ciyam.sessid === "" ) || ( g_own_picture_asked === ciyam.sessid ) )
      return;

   g_own_picture_asked = ciyam.sessid;

   var user = ciyam.username || "";

   try
   {
      var kept = JSON.parse( sessionStorage.getItem( c_own_picture_key ) || "null" );

      if( kept && ( kept.user === user ) )
      {
         own_picture_show( kept.data );

         return;
      }
   }
   catch( e )
   {
   }

   // NOTE: My account reads it itself, and keeps it ("load_picture( )").
   if( g_apps_options.current === "account" )
      return;

   var query = "access=" + ciyam.access + "&device=" + ciyam.device + "&session=" + ciyam.sessid;
   var asked = ciyam.sessid;

   try
   {
      var answer = await fetch( ciyam.get_cws_url( ) + "/user-files?" + query + "&format=text" );
      var listing = answer.ok ? await answer.text( ) : "";
      var name = picture_found( listing );
      var blob = null;

      // NOTE: Only what was read is kept for the tab - a listing or picture that couldn't be read says nothing of whether there is one,
      // so it is asked again as the page is next refreshed (found by review, 2026-12-02).
      if( !answer.ok || is_error_response( listing ) )
         throw new Error( "not read" );

      if( name !== "" )
      {
         var response = await fetch( ciyam.host_info + "/(0)/" + encodeURIComponent( user || "admin" ) + "/" + name + "?" + query );

         if( !response.ok )
            throw new Error( "not read" );

         blob = new Blob( [ await response.blob( ) ], { type: ( name === c_picture_names[ 0 ] ) ? "image/webp" : "image/jpeg" } );
      }

      if( ciyam.sessid === asked )
         own_picture_keep_blob( blob );
   }
   catch( e )
   {
      if( g_own_picture_asked === asked )
         g_own_picture_asked = "";
   }
}

// ====================================================================
// Pictures of people (2026-12-04) - each person's own, in place of their initial where people are listed ("pictures_paint( )").
// The node says who of them has one and when it last changed ("/pictures", "pictures_parse( )"), so each is read once, and again
// only once it has changed, and nothing is asked for anyone without one. Kept for the page as an address made from what was read
// ("blob:"), never the node's own address in the page; let go on signing out.
// ====================================================================

// NOTE: How long what the node said of someone's picture stands before it is asked again.
const c_pictures_fresh_ms = 60 * 1000;

// NOTE: { <name>: { file, time, url, asked } } - "url" "" for none (yet).
var g_pictures = { };
var g_pictures_session = "";

function pictures_forget( )
{
   Object.keys( g_pictures ).forEach( function( name )
   {
      if( g_pictures[ name ].url !== "" )
         URL.revokeObjectURL( g_pictures[ name ].url );
   } );

   g_pictures = { };
   g_pictures_session = "";
}

// NOTE: The pictures of "names" read where they are new or have changed - then "redraw( )", if any did. "send", if given,
// asks for their display names (as "displays_load( )").
async function pictures_load( names, redraw, send )
{
   if( ciyam.sessid === "" )
      return;

   // NOTE: Their display names too, for the same names (2026-12-21).
   displays_load( names, redraw, send );

   if( g_pictures_session !== ciyam.sessid )
   {
      pictures_forget( );

      g_pictures_session = ciyam.sessid;
   }

   var session = ciyam.sessid;
   var now = Date.now( );
   var query = "access=" + ciyam.access + "&device=" + ciyam.device + "&session=" + ciyam.sessid;
   var changed = false;

   var asks = pictures_asks( ( names || [ ] ).filter( function( name )
   {
      return !g_pictures[ name ] || ( ( now - g_pictures[ name ].asked ) >= c_pictures_fresh_ms );
   } ), c_pictures_most );

   for( var i = 0; i < asks.length; i++ )
   {
      var found = null;

      // NOTE: Taken as asked before the answer, so a list drawn again meanwhile doesn't ask the same.
      asks[ i ].forEach( function( name )
      {
         if( !g_pictures[ name ] )
            g_pictures[ name ] = { file: "", time: 0, url: "", asked: 0 };

         g_pictures[ name ].asked = now;
      } );

      try
      {
         var answer = await fetch( ciyam.get_cws_url( ) + "/pictures?options=" + encodeURIComponent( "names=" + asks[ i ].join( "," ) ) + "&"
          + query + "&format=text" );
         var text = answer.ok ? await answer.text( ) : "";

         if( !answer.ok || is_error_response( text ) )
            throw new Error( "not read" );

         found = pictures_parse( text );
      }
      catch( e )
      {
         // NOTE: Not read says nothing of whether they have one - asked again as the list is next drawn.
         asks[ i ].forEach( function( name ) { g_pictures[ name ].asked = 0; } );

         continue;
      }

      if( ciyam.sessid !== session )
         return;

      for( var j = 0; j < asks[ i ].length; j++ )
      {
         var known = g_pictures[ asks[ i ][ j ] ];
         var said = found[ asks[ i ][ j ] ] || null;

         if( said === null )
         {
            if( known.url !== "" )
            {
               URL.revokeObjectURL( known.url );

               changed = true;
            }

            known.file = "";
            known.time = 0;
            known.url = "";

            continue;
         }

         if( ( known.url !== "" ) && ( known.file === said.file ) && ( known.time === said.time ) )
            continue;

         try
         {
            var response = await fetch( ciyam.host_info + "/(0)/" + encodeURIComponent( asks[ i ][ j ] ) + "/" + said.file + "?" + query );

            if( !response.ok )
               throw new Error( "not read" );

            var blob = new Blob( [ await response.blob( ) ], { type: ( said.file === c_picture_names[ 0 ] ) ? "image/webp" : "image/jpeg" } );

            if( ciyam.sessid !== session )
               return;

            if( known.url !== "" )
               URL.revokeObjectURL( known.url );

            known.file = said.file;
            known.time = said.time;
            known.url = URL.createObjectURL( blob );

            changed = true;
         }
         catch( e )
         {
            known.asked = 0;
         }
      }
   }

   if( changed && ( typeof redraw === "function" ) )
      redraw( );
}

// ====================================================================
// Display names (2026-12-21) - each person's own name for others to see, shown in place of their username where they have one
// ("person_name( )" in "chat_parse.js"), the username kept on hand (a tip, the member list). Asked of the node for the names
// whose pictures are asked ("/displays", "displays_parse( )"), and taken by the chat from each room's read ("extra=ENHANCED");
// kept for the page and let go on signing out. A name drawn with "person_set( )" is drawn again as its display name comes.
// ====================================================================

// NOTE: { <name>: <display name> }, when each name was last asked of the node, and which it has answered for.
var g_displays = { };
var g_displays_asked = { };
var g_displays_answered = { };
var g_displays_session = "";

function displays_forget( )
{
   g_displays = { };
   g_displays_asked = { };
   g_displays_answered = { };
   g_displays_session = "";
}

// NOTE: "name"'s display name as now known ("" for none) - true if that changed what is shown.
function displays_note( name, display )
{
   var now = display || "";

   g_displays_answered[ name ] = true;

   if( ( g_displays[ name ] || "" ) === now )
      return false;

   if( now === "" )
      delete g_displays[ name ];
   else
      g_displays[ name ] = now;

   return true;
}

// NOTE: Your own name as the pages show it (2026-12-23: Home and the account menu) - your display name if you have one, as kept for the
// tab until the node says, so a page doesn't open on one and change to the other. Your username is on My account.
const c_own_name_key = "cws.own_name";

// NOTE: The session the node has said it for - not while it is being asked.
var g_own_name_session = "";

// NOTE: The asking of it going on now - a page asks twice as it opens, and the second took no answer yet as no display name (2026-12-25).
var g_own_name_asking = null;

function own_name( )
{
   var name = ciyam.username || "";

   if( ciyam.is_admin || ( name === "" ) )
      return account_display_name( name, ciyam.is_admin );

   if( ( g_own_name_session === ciyam.sessid ) && ( g_displays_session === ciyam.sessid ) )
      return person_name( name, g_displays );

   try
   {
      var kept = JSON.parse( sessionStorage.getItem( c_own_name_key ) || "null" );

      return ( kept && ( kept.user === name ) && kept.shown ) ? String( kept.shown ) : name;
   }
   catch( e )
   {
      return name;
   }
}

// NOTE: Asked of the node, then shown where a page has it - the account menu, and what the page does with it ("on_own_name( )").
async function own_name_load( )
{
   if( ciyam.is_admin || ( ( ciyam.username || "" ) === "" ) || ( ciyam.sessid === "" ) )
      return;

   var asked = ciyam.sessid;

   if( g_own_name_asking === asked )
      return;

   g_own_name_asking = asked;

   var before = own_name( );

   await displays_load( [ ciyam.username ] );

   if( g_own_name_asking === asked )
      g_own_name_asking = null;

   if( ( ciyam.sessid !== asked ) || !g_displays_answered[ ciyam.username ] )
      return;

   g_own_name_session = asked;

   own_name_show( before );
}

function own_name_show( before )
{
   var now = own_name( );

   try
   {
      sessionStorage.setItem( c_own_name_key, JSON.stringify( { user: ciyam.username, shown: now } ) );
   }
   catch( e )
   {
   }

   if( now === before )
      return;

   if( document.getElementById( "apps_rail" ) !== null )
      apps_rail_refresh( account_display_name( ciyam.username, ciyam.is_admin ) );

   if( typeof on_own_name === "function" )
      on_own_name( );
}

// NOTE: "element" showing "name" - as their display name, if known, with their username as its tip - and drawn again as that changes.
function person_set( element, name )
{
   var shown = person_name( name, g_displays );

   element.dataset.person = name;
   element.textContent = shown;

   if( shown !== name )
      element.title = name;
   else
      element.removeAttribute( "title" );
}

function displays_repaint( )
{
   document.querySelectorAll( "[data-person]" ).forEach( function( element )
   {
      person_set( element, element.dataset.person );
   } );
}

// NOTE: The display names of "names" asked where new, or not asked for a minute - then those drawn again, and "redraw( )" if any changed.
// "send( url )", if given, asks instead - the chat's, queued with its own requests ("chat_displays_send( )"), answering with the text.
async function displays_load( names, redraw, send )
{
   if( ciyam.sessid === "" )
      return;

   if( g_displays_session !== ciyam.sessid )
   {
      displays_forget( );

      g_displays_session = ciyam.sessid;
   }

   var session = ciyam.sessid;
   var now = Date.now( );
   var changed = false;

   var asks = pictures_asks( ( names || [ ] ).filter( function( name )
   {
      return !g_displays_asked[ name ] || ( ( now - g_displays_asked[ name ] ) >= c_pictures_fresh_ms );
   } ), c_pictures_most );

   for( var i = 0; i < asks.length; i++ )
   {
      asks[ i ].forEach( function( name ) { g_displays_asked[ name ] = now; } );

      var found = null;

      try
      {
         var url = ciyam.get_cws_url( ) + "/displays?options=" + encodeURIComponent( "names=" + asks[ i ].join( "," ) )
          + "&access=" + ciyam.access + "&device=" + ciyam.device + "&format=text&session=" + ciyam.sessid;

         var text = "";

         if( send )
            text = await send( url );
         else
         {
            var answer = await fetch( url );

            text = answer.ok ? await answer.text( ) : "";
         }

         if( ( text === "" ) || is_error_response( text ) )
            throw new Error( "not read" );

         found = displays_parse( text );
      }
      catch( e )
      {
         asks[ i ].forEach( function( name ) { g_displays_asked[ name ] = 0; } );

         continue;
      }

      if( ciyam.sessid !== session )
         return;

      asks[ i ].forEach( function( name )
      {
         if( displays_note( name, found[ name ] || "" ) )
            changed = true;
      } );
   }

   if( changed )
   {
      displays_repaint( );

      if( typeof redraw === "function" )
         redraw( );
   }
}

// NOTE: "name"'s picture in "avatar" (their initial drawn there on its colour) where there is one.
function pictures_paint( avatar, name )
{
   var known = g_pictures[ name ];

   if( !known || ( known.url === "" ) )
      return;

   var image = document.createElement( "img" );

   image.alt = "";
   image.src = known.url;

   // NOTE: Not dragged by the browser (2026-12-31) - a call's box taken hold of by someone's picture stayed where it was.
   image.draggable = false;

   avatar.replaceChildren( image );
   avatar.style.background = "";
   avatar.classList.add( "has-picture" );
}

// ====================================================================
// About (2026-12-04) - from the app rail's mark, or My account on a phone: the logo turning as at the sign in, what CIYAM is, this
// node and its version, the licence - and a faint ">_" opening the console. The console is admin's in the rail; for anyone else it
// is here, out of the way (Ian, 2026-12-04: "a little dot to click on or the like ... don't confuse normies with it"). The "`" key
// opens it too, on a computer, while nothing is being typed.
// ====================================================================

var g_about_focused = null;

function apps_about( )
{
   var scrim = document.getElementById( "about_scrim" );

   if( scrim === null )
      scrim = apps_about_build( );

   g_about_focused = document.activeElement;

   document.getElementById( "about_node" ).textContent = window.location.host;

   scrim.hidden = false;

   document.getElementById( "about_close" ).focus( );
   document.addEventListener( "keydown", apps_about_keydown, true );

   apps_about_version( );
}

function apps_about_build( )
{
   var scrim = apps_element( "div", "chat-scrim apps-about-scrim" );
   var box = apps_element( "div", "chat-dialog apps-about" );

   scrim.id = "about_scrim";
   scrim.hidden = true;

   box.id = "about_box";
   box.setAttribute( "role", "dialog" );
   box.setAttribute( "aria-modal", "true" );
   box.setAttribute( "aria-labelledby", "about_title" );

   var brand = apps_element( "div", "chat-brand apps-about-brand" );
   var title = apps_element( "h2", "chat-wordmark", "CIYAM" );

   title.id = "about_title";

   brand.appendChild( signin_logo( "turn" ) );
   brand.appendChild( title );

   var facts = apps_element( "dl", "apps-about-facts" );

   [ [ "This node", "about_node" ], [ "Version", "about_version" ] ].forEach( function( fact )
   {
      var row = apps_element( "div" );
      var value = apps_element( "dd", "chat-mono" );

      value.id = fact[ 1 ];

      row.appendChild( apps_element( "dt", "", fact[ 0 ] ) );
      row.appendChild( value );
      facts.appendChild( row );
   } );

   var site = apps_element( "a", "", "ciyam.org" );

   site.href = "https://ciyam.org";
   site.target = "_blank";
   site.rel = "noopener noreferrer";

   var licence = apps_element( "p", "chat-dialog-note apps-about-licence", "Copyright (c) 2012-2027 CIYAM Developers. Open source, under the MIT/X11 licence - " );

   licence.appendChild( site );

   var actions = apps_element( "div", "chat-dialog-actions" );
   var close = apps_element( "button", "chat-btn", "Close" );

   close.type = "button";
   close.id = "about_close";
   close.addEventListener( "click", apps_about_close );

   // NOTE: In the desktop app, choosing another node - beside "This node" (2026-12-20: the app's own menu is out of sight until Alt).
   if( signin_desktop_app( ) !== null )
   {
      var change = apps_element( "button", "chat-btn", "Change node…" );

      change.type = "button";
      change.id = "about_change_node";
      change.addEventListener( "click", function( ) { apps_about_close( ); signin_desktop_app( ).change_node( ); } );

      actions.appendChild( change );
   }

   actions.appendChild( close );

   var console_button = apps_element( "button", "apps-about-console", ">_" );

   console_button.type = "button";
   console_button.id = "about_console";
   console_button.title = "Console";
   console_button.setAttribute( "aria-label", "Console" );
   console_button.addEventListener( "click", function( ) { apps_about_close( ); apps_open_console( ); } );

   box.appendChild( brand );
   box.appendChild( apps_element( "p", "apps-about-what", "Software manufacturing" ) );
   box.appendChild( apps_element( "p", "chat-dialog-note apps-about-lede", "Self-hosted and end-to-end encrypted. Your node, your keys." ) );
   box.appendChild( facts );
   box.appendChild( licence );
   box.appendChild( actions );
   box.appendChild( console_button );

   scrim.appendChild( box );

   scrim.addEventListener( "click", function( event )
   {
      if( event.target === scrim )
         apps_about_close( );
   } );

   document.body.appendChild( scrim );

   return scrim;
}

function apps_about_close( )
{
   var scrim = document.getElementById( "about_scrim" );

   if( ( scrim === null ) || scrim.hidden )
      return;

   scrim.hidden = true;

   document.removeEventListener( "keydown", apps_about_keydown, true );

   if( g_about_focused && g_about_focused.isConnected )
      g_about_focused.focus( );

   g_about_focused = null;
}

// NOTE: Escape closes it; Tab stays among its buttons and link.
function apps_about_keydown( event )
{
   if( event.key === "Escape" )
   {
      event.preventDefault( );
      event.stopPropagation( );

      apps_about_close( );
   }
   else if( event.key === "Tab" )
   {
      var stops = Array.prototype.slice.call( document.querySelectorAll( "#about_box a, #about_box button" ) );
      var at = stops.indexOf( document.activeElement );

      event.preventDefault( );

      stops[ ( at + ( event.shiftKey ? stops.length - 1 : 1 ) + stops.length ) % stops.length ].focus( );
   }
}

// NOTE: Asked each time it opens - "" until known, and left so if it can't be read.
async function apps_about_version( )
{
   var shown = document.getElementById( "about_version" );
   var asked = ciyam.sessid;

   if( shown.textContent === "" )
      shown.textContent = "…";

   try
   {
      var answer = await fetch( ciyam.get_cws_url( ) + "/version?access=" + ciyam.access + "&device=" + ciyam.device + "&session=" + ciyam.sessid
       + "&format=text" );
      var text = answer.ok ? node_version_text( await answer.text( ) ) : "";

      if( ciyam.sessid === asked )
         shown.textContent = text || "Not known";
   }
   catch( e )
   {
      shown.textContent = "Not known";
   }
}

// NOTE: The page's own console - its drawer where it has one, else a page of its own.
function apps_open_console( )
{
   if( g_apps_options.console )
      g_apps_options.console( );
   else
      window.location.href = "console.html";
}

// NOTE: "`" opens the console, on a computer, while nothing is being typed - no dialog open, no field, no key held with it.
function apps_console_key( event )
{
   if( ( event.key !== "`" ) || event.ctrlKey || event.altKey || event.metaKey || ( ciyam.sessid === "" ) )
      return;

   var at = document.activeElement;

   if( at && ( at.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test( at.tagName ) ) )
      return;

   if( document.querySelector( ".chat-scrim:not([hidden])" ) )
      return;

   event.preventDefault( );

   apps_open_console( );
}

// NOTE: Technical details (the UI review, 2026-12-03) - room numbers, sessions, device ids and polling were in the everyday screens;
// 2026-12-03: "room IDs should be discoverable ... that will leave diagnostic information available". Each is a "<details
// class="chat-tech">" with a Copy (".chat-tech-copy") putting its lines on the clipboard to paste into a message - each "<dt>" and
// "<dd>" pair in its "<dl>", or a "[data-tech-line]". Closed each time it is shown (2026-12-07: "It should always start collapsed,
// and not remember the expanded state") - the menu's as the menu opens ("apps_menu_open( )"), the room's as a room is opened.
// Until then it was kept open or closed on this browser, and admin's open at first - what was kept only removed now.
const c_apps_storage_tech_open = "cws.tech_open";

function apps_tech_install( root )
{
   try
   {
      localStorage.removeItem( c_apps_storage_tech_open );
   }
   catch( e )
   {
   }

   ( root || document ).querySelectorAll( "details.chat-tech" ).forEach( function( fold )
   {
      if( fold.dataset.tech === "1" )
         return;

      fold.dataset.tech = "1";
      fold.open = false;

      var copy = fold.querySelector( ".chat-tech-copy" );

      if( copy )
         copy.addEventListener( "click", function( ) { apps_tech_copy( fold, copy ); } );
   } );
}

// NOTE: Each fold in "root" closed - as what holds it is shown again.
function apps_tech_close( root )
{
   ( root || document ).querySelectorAll( "details.chat-tech" ).forEach( function( fold ) { fold.open = false; } );
}

// NOTE: A fold's lines as text - "Number: #0000004", one a line, those hidden left out.
function apps_tech_text( fold )
{
   var lines = [ ];

   fold.querySelectorAll( "dl > div, [data-tech-line]" ).forEach( function( row )
   {
      if( row.hidden )
         return;

      var term = row.querySelector( "dt" );
      var value = row.querySelector( "dd" );

      if( term && value )
         lines.push( term.textContent.trim( ).replace( /:$/, "" ) + ": " + value.textContent.trim( ) );
      else
         lines.push( row.textContent.trim( ) );
   } );

   return lines.join( "\n" );
}

async function apps_tech_copy( fold, button )
{
   var copied = await apps_copy_text( apps_tech_text( fold ) );

   button.textContent = copied ? "Copied" : "Couldn't copy";

   window.setTimeout( function( ) { button.textContent = "Copy"; }, 2000 );
}

// NOTE: The clipboard API needs a secure page - "localhost" is one, a plain "http://" node is not - so a hidden text area and
// "copy" stand in for it there (as the console's "copy_text( )").
async function apps_copy_text( text )
{
   try
   {
      if( navigator.clipboard && window.isSecureContext )
      {
         await navigator.clipboard.writeText( text );

         return true;
      }
   }
   catch( e )
   {
   }

   var area = document.createElement( "textarea" );

   area.value = text;
   area.setAttribute( "readonly", "" );
   area.style.position = "fixed";
   area.style.opacity = "0";

   document.body.appendChild( area );

   area.select( );

   var copied = false;

   try
   {
      copied = document.execCommand( "copy" );
   }
   catch( e )
   {
   }

   area.remove( );

   return copied;
}

// ====================================================================
// The app rail (2026-12-04)
// ====================================================================

// NOTE: One shell for every app (the UI review's N1, 2026-12-03: three ways to change app, and the chat unlike the rest) - on a
// desktop a narrow rail down the left: the CIYAM mark, the apps, each with what waits in it, the console for admin at its foot,
// and who is signed in with the one account menu - My account, Theme, Technical details and Sign out, and what a page adds to it.
// The app's own sections beside it are the page's. In place of the switcher ("apps_build( )", kept for the console's page).
//
//    apps_rail_build( document.getElementById( "apps_rail" ), options )
//
//   options as "apps_build( )"'s, and:
//   options.on_current     optional - the page's own app chosen in the rail (its first section, say)
//   options.console        optional - the console chosen in the rail, opened as the page has it (a drawer); a page of its own if not
//   options.menu_items     optional - [ { id, label, state_id, on_click, show } ] in the account menu after My account (the chat's
//                          desktop notifications); "show" a function deciding whether it is shown each time the menu opens
//   options.menu_tech      optional - function( facts, actions ) adding the page's own to Technical details (the chat's Refresh)
//   options.menu_opened    optional - called as the menu opens, to bring the page's items up to date
//
// Badges are each app's "<span data-badge>": "chat" (what waits in the chat, a count), "health" on Home and "keys" on My account
// (a dot - something needs you there). A page fills those it knows, as it fills its own sections' ("[data-badge='chat']").

const c_apps_rail_icons = {
   home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
   chat: "M4 5h16v11H8l-4 4z",
   account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0",
   console: "M4 6l5 5-5 5M12 18h8"
};

const c_apps_rail_badges = { home: "health", chat: "chat", account: "keys" };

// NOTE: Who the rail's items were last drawn for - drawn again only when that changes, so the badges a page has filled stay.
var g_apps_rail_drawn = "";

// NOTE: The badges as last filled, kept for the tab's session (2026-12-08) - a page fills only those it knows (My account no chat
// count, Home and the chat no keys dot), so each shows the others' as last seen until it knows better.
const c_apps_badges_key = "cws.app_badges";

function apps_badges_kept( )
{
   try
   {
      var kept = JSON.parse( sessionStorage.getItem( c_apps_badges_key ) || "null" );

      if( kept && ( kept.session === ciyam.sessid ) )
         return kept.badges || { };
   }
   catch( e )
   {
   }

   return { };
}

function apps_badge_keep( badge )
{
   var badges = apps_badges_kept( );

   badges[ badge.dataset.badge ] = { text: badge.textContent, hidden: badge.hidden, problem: badge.classList.contains( "is-problem" ) };

   try
   {
      sessionStorage.setItem( c_apps_badges_key, JSON.stringify( { session: ciyam.sessid, badges: badges } ) );
   }
   catch( e )
   {
   }
}

// NOTE: In the chat, whether the keys are set up - once as it opens - for My account's dot; not taken from the badge as kept, which
// My account hides while it reads them or they are being set up (found by review). Home and My account ask themselves.
var g_apps_keys_asked = "";

async function apps_keys_ask( )
{
   if( ( g_apps_options.current !== "chat" ) || ( ciyam.sessid === "" ) || ( g_apps_keys_asked === ciyam.sessid ) )
      return;

   g_apps_keys_asked = ciyam.sessid;

   var asked = ciyam.sessid;

   try
   {
      var answer = await fetch( ciyam.get_cws_url( ) + "/user-keys?access=" + ciyam.access + "&device=" + ciyam.device
       + "&format=text&session=" + ciyam.sessid );
      var text = answer.ok ? ( await answer.text( ) ).trim( ) : "";

      if( !answer.ok || ( ciyam.sessid !== asked ) || is_error_response( text ) )
         return;

      // NOTE: As "keys_state( )" ("account_parse.js") says none - keys in the form from before 2026-10-25 as none too.
      var none = ( text === "[none]" ) || /^UK[12]:/.test( text );

      document.querySelectorAll( "[data-badge='keys']" ).forEach( function( badge )
      {
         badge.textContent = "1";
         badge.hidden = !none;
      } );
   }
   catch( e )
   {
   }
}

// NOTE: Each of the rail's and the bar's badges shown as kept, then kept again as the page fills it.
function apps_badges_follow( )
{
   var badges = apps_badges_kept( );

   document.querySelectorAll( ".apps-rail-badge[data-badge]" ).forEach( function( badge )
   {
      var kept = badges[ badge.dataset.badge ];

      if( kept )
      {
         badge.textContent = kept.text;
         badge.hidden = kept.hidden;
         badge.classList.toggle( "is-problem", !!kept.problem );
      }

      new MutationObserver( function( )
      {
         if( ciyam.sessid !== "" )
            apps_badge_keep( badge );
      } ).observe( badge, { attributes: true, attributeFilter: [ "hidden", "class" ], childList: true, characterData: true, subtree: true } );
   } );
}

function apps_rail_build( rail, options )
{
   g_apps_options = options || { };
   g_apps_rail_drawn = "";

   apps_favicon( );

   rail.replaceChildren( );

   // NOTE: The mark opens About (2026-12-04) - the project, this node, and a way into the console for anyone ("apps_about( )").
   var mark = apps_element( "button", "apps-rail-mark" );

   mark.type = "button";
   mark.id = "apps_rail_mark";
   mark.title = "About CIYAM";
   mark.setAttribute( "aria-label", "About CIYAM" );
   mark.appendChild( signin_logo( "" ) );
   mark.addEventListener( "click", function( ) { apps_menu_close( false ); apps_about( ); } );

   var list = apps_element( "div", "apps-rail-apps" );

   list.id = "apps_rail_apps";

   var foot = apps_element( "div", "apps-rail-apps apps-rail-foot" );

   foot.id = "apps_rail_foot";

   rail.appendChild( mark );
   rail.appendChild( list );
   rail.appendChild( apps_element( "span", "apps-rail-spacer" ) );
   rail.appendChild( foot );
   rail.appendChild( apps_user_menu( ) );

   document.removeEventListener( "keydown", apps_console_key );
   document.addEventListener( "keydown", apps_console_key );

   apps_listen( );

   apps_refresh( );
}

// NOTE: The rail's apps for who is signed in - the console at the foot, for admin.
function apps_rail_draw( )
{
   var drawn_for = ( ciyam.is_admin ? "admin" : "member" ) + ":" + ciyam.sessid;

   if( drawn_for === g_apps_rail_drawn )
      return;

   g_apps_rail_drawn = drawn_for;

   var list = document.getElementById( "apps_rail_apps" );
   var foot = document.getElementById( "apps_rail_foot" );

   list.replaceChildren( );
   foot.replaceChildren( );

   switcher_apps( ciyam.is_admin, false, g_apps_options.current ).forEach( function( app )
   {
      ( ( app.key === "console" ) ? foot : list ).appendChild( apps_rail_item( app, false ) );
   } );

   // NOTE: A phone's bar along the bottom, where a page has one ("apps_bottombar") - the same apps, the console aside.
   var bar = document.getElementById( "apps_bottombar" );

   if( bar !== null )
   {
      bar.replaceChildren( );

      switcher_apps( ciyam.is_admin, true, g_apps_options.current ).forEach( function( app )
      {
         bar.appendChild( apps_rail_item( app, true ) );
      } );
   }

   apps_badges_follow( );
}

// NOTE: "in_bar" - for a phone's bar along the bottom rather than the rail.
function apps_rail_item( app, in_bar )
{
   var item = apps_element( "a", ( in_bar ? "apps-bar-item" : "apps-rail-item" ) + ( app.current ? " is-current" : "" ) );

   item.dataset.key = app.key;

   // NOTE: The address a new tab needs - so the browser's own "Open in new tab" works too.
   item.href = app.current ? "#" : apps_address( app, "" );

   if( app.current )
      item.setAttribute( "aria-current", "page" );

   // NOTE: On a phone, Account is who is signed in - their initial or picture, opening the account menu from below (2026-12-15: in
   // place of a card at the foot of each app's list, which took a lot of a phone's screen). My account is the menu's first item.
   var menu_tab = in_bar && ( app.key === "account" );

   if( menu_tab )
   {
      var avatar = apps_element( "span", "apps-bar-avatar" );

      avatar.setAttribute( "aria-hidden", "true" );

      item.appendChild( avatar );

      item.setAttribute( "aria-haspopup", "menu" );
      item.setAttribute( "aria-controls", "user_menu" );
      item.setAttribute( "aria-expanded", "false" );
   }
   else
      item.appendChild( apps_svg( c_apps_rail_icons[ app.key ], 22 ) );

   item.appendChild( apps_element( "span", "apps-rail-label", ( app.key === "account" ) ? "Account" : app.title ) );

   if( c_apps_rail_badges[ app.key ] )
   {
      var badge = apps_element( "span", "apps-rail-badge" + ( ( app.key === "chat" ) ? "" : " is-dot" ) );

      badge.dataset.badge = c_apps_rail_badges[ app.key ];
      badge.hidden = true;

      item.appendChild( badge );
   }

   var choose = function( event )
   {
      event.preventDefault( );

      apps_menu_close( false );

      if( app.current )
      {
         if( g_apps_options.on_current )
            g_apps_options.on_current( );
      }
      else if( ( app.key === "console" ) && g_apps_options.console && !switch_wants_new_tab( event ) )
         g_apps_options.console( );
      else
         apps_go( app.key, "", event );
   };

   item.addEventListener( "click", function( event )
   {
      if( !menu_tab || switch_wants_new_tab( event ) )
      {
         choose( event );

         return;
      }

      event.preventDefault( );
      event.stopPropagation( );

      if( document.getElementById( "user_menu" ).hidden )
         apps_menu_open( item );
      else
         apps_menu_close( false );
   } );

   // NOTE: The middle button - a new tab, on the session.
   item.addEventListener( "auxclick", function( event )
   {
      if( event.button === 1 )
         choose( event );
   } );

   return item;
}

// NOTE: The one account menu (2026-12-04) - the chat's, now every app's: who is signed in, My account, what the page adds,
// Preferences, About CIYAM, Technical details and Sign out (Theme a step-through item until 2026-12-06 - now in Preferences). Its
// ids are the chat's, so what the chat fills and its suites find are where they were.
function apps_user_menu( )
{
   var wrap = apps_element( "div", "chat-user apps-rail-user" );

   var avatar = apps_element( "button", "chat-avatar apps-rail-avatar" );

   avatar.type = "button";
   avatar.id = "user_avatar";
   avatar.setAttribute( "aria-haspopup", "menu" );
   avatar.setAttribute( "aria-expanded", "false" );
   avatar.setAttribute( "aria-controls", "user_menu" );

   var menu = apps_element( "div", "chat-user-menu apps-user-menu" );

   menu.id = "user_menu";
   menu.hidden = true;
   menu.setAttribute( "role", "menu" );
   menu.setAttribute( "aria-labelledby", "user_avatar" );

   var head = apps_element( "div", "chat-user-menu-head" );
   var initial = apps_element( "span", "chat-avatar chat-avatar--large" );

   initial.id = "user_menu_initial";
   initial.setAttribute( "aria-hidden", "true" );

   var name = apps_element( "b", "chat-user-menu-name" );

   name.id = "user_menu_name";

   var role = apps_element( "span", "apps-user-menu-role" );

   role.id = "user_menu_role";

   head.appendChild( initial );
   head.appendChild( name );
   head.appendChild( role );

   menu.appendChild( head );

   var account = apps_menu_item( "menu_account", "My account…" );

   account.title = "Opens your account here - ctrl or cmd and click for a new tab";
   account.hidden = ( g_apps_options.current === "account" );
   // NOTE: In this tab, or with ctrl or cmd and click its own - one already on this session reused and taken back to its start,
   // not reloaded (as the chat's Account settings did, 2026-10-09).
   account.addEventListener( "click", function( event )
   {
      apps_menu_close( false );

      // NOTE: On My account itself - offered there from a phone's Account tab - back to its start, as the tab did before it opened this.
      if( ( g_apps_options.current === "account" ) && !switch_wants_new_tab( event ) )
      {
         if( g_apps_options.on_current )
            g_apps_options.on_current( );

         return;
      }

      var app = switcher_apps( ciyam.is_admin, false, g_apps_options.current ).filter( function( entry )
      {
         return entry.key === "account";
      } )[ 0 ];

      if( switch_wants_new_tab( event ) )
         open_app_tab( app.tab, apps_address( app, "" ), ciyam.sessid, function( tab ) { tab.location.hash = "mine"; } );
      else
         apps_go( "account", "", event );
   } );

   menu.appendChild( account );

   ( g_apps_options.menu_items || [ ] ).forEach( function( extra )
   {
      var item = apps_menu_item( extra.id, extra.label, extra.state_id );

      if( extra.role )
         item.setAttribute( "role", extra.role );

      item.addEventListener( "click", function( event ) { extra.on_click( event ); } );

      menu.appendChild( item );
   } );

   // NOTE: The theme and what else is set for this device - My account's Preferences (2026-12-06).
   var preferences = apps_menu_item( "menu_preferences", "Preferences…" );

   preferences.addEventListener( "click", function( event )
   {
      apps_menu_close( false );

      if( g_apps_options.current === "account" )
         window.location.hash = "preferences";
      else
         apps_go( "account", "#preferences", event );
   } );

   menu.appendChild( preferences );

   // NOTE: About - as the rail's mark opens it, and on a phone, which has no rail (2026-12-06).
   var about = apps_menu_item( "menu_about", "About CIYAM" );

   about.addEventListener( "click", function( )
   {
      apps_menu_close( false );

      apps_about( );
   } );

   menu.appendChild( about );

   // NOTE: The session's details - a fold, closed each time the menu opens, with Copy ("apps_tech_install( )"). "Session type" is
   // the server's term - "[adm]" for a session opened with the admin PIN, "[std]" for any other.
   var tech = apps_element( "details", "chat-tech chat-user-menu-tech" );

   tech.id = "menu_tech";
   tech.appendChild( apps_element( "summary", "", "Technical details" ) );

   var facts = apps_element( "dl", "chat-user-menu-facts" );

   [ [ "Device:", "user_menu_device", true ], [ "Session type:", "user_menu_type", false ],
    [ "Session:", "user_menu_session", true ] ].forEach( function( fact )
   {
      var row = apps_element( "div", "" );
      var value = apps_element( "dd", fact[ 2 ] ? "chat-mono" : "" );

      value.id = fact[ 1 ];

      row.appendChild( apps_element( "dt", "", fact[ 0 ] ) );
      row.appendChild( document.createTextNode( " " ) );
      row.appendChild( value );

      facts.appendChild( row );
   } );

   var actions = apps_element( "div", "chat-tech-actions" );
   var copy = apps_element( "button", "chat-btn chat-btn--small chat-tech-copy", "Copy" );

   copy.type = "button";

   actions.appendChild( copy );

   tech.appendChild( facts );
   tech.appendChild( actions );

   if( g_apps_options.menu_tech )
      g_apps_options.menu_tech( facts, actions );

   menu.appendChild( tech );

   var sign_out = apps_menu_item( "menu_sign_out", "Sign out" );

   sign_out.addEventListener( "click", function( )
   {
      apps_menu_close( false );

      apps_sign_out_everywhere( );
   } );

   menu.appendChild( sign_out );

   avatar.addEventListener( "click", function( )
   {
      if( menu.hidden )
         apps_menu_open( );
      else
         apps_menu_close( false );
   } );

   wrap.appendChild( avatar );
   wrap.appendChild( menu );

   // NOTE: A click anywhere outside it closes it, as Escape does - the menu itself included where it is a sheet, out of the rail.
   document.addEventListener( "click", function( event )
   {
      if( !menu.hidden && !event.target.closest( ".apps-rail-user" ) && !event.target.closest( "#user_menu" ) )
         apps_menu_close( false );
   } );

   document.addEventListener( "keydown", function( event )
   {
      if( ( event.key === "Escape" ) && !menu.hidden )
         apps_menu_close( true );
   } );

   return wrap;
}

function apps_menu_item( id, label, state_id )
{
   var item = apps_element( "button", "chat-user-menu-item" + ( state_id ? " chat-notify-item" : "" ) );

   item.type = "button";
   item.id = id;
   item.setAttribute( "role", "menuitem" );

   if( state_id )
   {
      item.appendChild( apps_element( "span", "", label ) );

      var state = apps_element( "span", "chat-notify-item-state" );

      state.id = state_id;

      item.appendChild( state );
   }
   else
      item.textContent = label;

   return item;
}

// NOTE: "opener" - on a phone, which has no rail, what opened it (My account's row): the menu shown from below as a sheet over the
// page, moved out of the rail and back again on closing (2026-12-06).
var g_apps_menu_opener = null;

function apps_menu_open( opener )
{
   var menu = document.getElementById( "user_menu" );

   if( opener )
   {
      var scrim = document.getElementById( "apps_menu_scrim" );

      if( scrim === null )
      {
         scrim = apps_element( "div", "apps-menu-scrim" );
         scrim.id = "apps_menu_scrim";

         document.body.appendChild( scrim );
      }

      g_apps_menu_opener = opener;

      opener.setAttribute( "aria-expanded", "true" );

      scrim.hidden = false;

      menu.classList.add( "is-sheet" );

      document.body.appendChild( menu );
   }

   // NOTE: Not on My account itself, but from a phone's Account tab there - its way back to the start (2026-12-15).
   document.getElementById( "menu_account" ).hidden = ( g_apps_options.current === "account" ) && !opener;

   ( g_apps_options.menu_items || [ ] ).forEach( function( extra )
   {
      if( extra.show )
         document.getElementById( extra.id ).hidden = !extra.show( );
   } );

   if( g_apps_options.menu_opened )
      g_apps_options.menu_opened( );

   apps_tech_close( menu );

   menu.hidden = false;

   document.getElementById( "user_avatar" ).setAttribute( "aria-expanded", "true" );

   var first = Array.prototype.slice.call( menu.querySelectorAll( ".chat-user-menu-item" ) ).filter( function( item )
   {
      return !item.hidden;
   } )[ 0 ];

   if( first )
      first.focus( );
}

function apps_menu_close( restore_focus )
{
   var menu = document.getElementById( "user_menu" );

   if( ( menu === null ) || menu.hidden )
      return;

   menu.hidden = true;

   var avatar = document.getElementById( "user_avatar" );

   avatar.setAttribute( "aria-expanded", "false" );

   if( menu.classList.contains( "is-sheet" ) )
   {
      menu.classList.remove( "is-sheet" );

      avatar.after( menu );

      document.getElementById( "apps_menu_scrim" ).hidden = true;

      var opener = g_apps_menu_opener;

      g_apps_menu_opener = null;

      if( opener )
      {
         opener.setAttribute( "aria-expanded", "false" );

         if( restore_focus )
            opener.focus( );
      }

      return;
   }

   if( restore_focus )
      avatar.focus( );
}

// NOTE: Who is signed in, on the rail and in its menu - the same initial and colour the chat gives them.
function apps_rail_refresh( name )
{
   if( ciyam.sessid === "" )
      return;

   apps_rail_draw( );

   call_tab_draw( );

   var colour = "var(--color-sender-" + sender_colour_index( name ) + ")";

   // NOTE: Their colour is by username, as in the chat.
   name = own_name( );

   [ "user_avatar", "user_menu_initial" ].forEach( function( id )
   {
      var element = document.getElementById( id );

      element.textContent = user_initial( name );
      element.style.background = colour;
   } );

   var avatar = document.getElementById( "user_avatar" );

   avatar.title = name + " - account menu";
   avatar.setAttribute( "aria-label", "Account menu for " + name );

   document.getElementById( "user_menu_name" ).textContent = name;

   apps_desktop_user( name );
   document.getElementById( "user_menu_role" ).textContent = ciyam.is_admin ? "Administrator" : "Member";
   document.getElementById( "user_menu_device" ).textContent = ciyam.device;
   document.getElementById( "user_menu_type" ).textContent = ciyam.is_admin ? "admin" : "standard";
   document.getElementById( "user_menu_session" ).textContent = ciyam.sessid;

   var role = ciyam.is_admin ? "Administrator" : "Member";

   document.querySelectorAll( ".apps-bar-avatar" ).forEach( function( initial )
   {
      initial.textContent = user_initial( name );
      initial.style.background = colour;

      initial.parentNode.setAttribute( "aria-label", "Account menu for " + name + " (" + role + ")" );
   } );
}
