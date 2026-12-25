// Copyright (c) 2026 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: The desktop app - a node's own pages, unchanged, in a window of their own. Everything it adds is here, in the main process:
// which node (asked the first time, "start.html"), links kept to it, what its pages may be allowed, sharing the screen, and staying
// open in the tray until Quit, which signs out. The pages get no Node at all; their preload ("node_preload.js") gives them a few things
// to ask of the app and nothing more, and the app's own first page has its own ("start_preload.js").

"use strict";

const { app, Menu, Tray, shell, dialog, ipcMain, session, nativeImage, powerMonitor, BrowserWindow,
 desktopCapturer } = require( "electron" );
const fs = require( "fs" );
const path = require( "path" );
const { execFile } = require( "child_process" );

// NOTE: Its own storage, apart from any browser's - so to the node it is a new device, signed in once with the PIN as a new browser
// is. Each node is an origin of its own in it, with its own saved accounts.
const c_partition = "persist:ciyam";

// NOTE: Who the app is to Windows - its notifications carry the name and icon of the Start menu entry with this id.
const c_app_id = "org.ciyam.desktop";

// NOTE: The first page's own storage, apart from the node's - nothing it may be allowed.
const c_start_partition = "ciyam-start";

// NOTE: The page a node opens on, and how long it has to answer when it is first chosen.
const c_home_page = "/home.html";
const c_chat_page = "/chat.html";
const c_node_check_ms = 8000;

// NOTE: All the node's pages may be allowed - calls (the camera and microphone, sharing the screen, choosing a speaker), alerts, full
// screen, Copy, and keeping the screen on in a call. Anything else is refused, and nothing at all to any other origin.
const c_allowed_permissions = [ "media", "fullscreen", "notifications", "display-capture", "screen-wake-lock", "speaker-selection",
 "clipboard-sanitized-write" ];

// NOTE: The most screens and windows offered to share - each a button.
const c_most_shared_sources = 8;

// NOTE: The tray's icon in pixels, scaled by the system to its own - Windows' is 16, a Linux panel's about 24, so twice each; and
// the longest Quit waits for the node's page to sign out - the chat's own sign out waits up to six seconds behind requests already queued
// ("c_sign_out_wait_ms").
const c_quit_wait_ms = 8000;
const c_restore_wait_ms = 300;
const c_tray_icon_size = ( process.platform === "linux" ) ? 48 : 32;

// NOTE: How a Linux desktop is asked whether anything shows tray icons - by "busctl" (systemd's) or "gdbus" (GLib's), whichever is
// there - and how long each has to answer.
const c_tray_ask_ms = 1000;
const c_tray_watcher = "org.kde.StatusNotifierWatcher";

const c_tray_asks =
[
   [ "busctl", [ "--user", "get-property", c_tray_watcher, "/StatusNotifierWatcher", c_tray_watcher, "IsStatusNotifierHostRegistered" ] ],
   [ "gdbus", [ "call", "--session", "--dest", c_tray_watcher, "--object-path", "/StatusNotifierWatcher", "--method",
    "org.freedesktop.DBus.Properties.Get", c_tray_watcher, "IsStatusNotifierHostRegistered" ] ]
];

// NOTE: Spelling checked by the system's own on Windows and macOS; on Linux Electron would fetch its dictionaries from elsewhere, so
// none there - nothing is asked of anywhere but the node.
const c_web_preferences = { partition: c_partition, contextIsolation: true, sandbox: true, nodeIntegration: false,
 spellcheck: ( process.platform !== "linux" ), backgroundThrottling: false, autoplayPolicy: "no-user-gesture-required",
 preload: path.join( __dirname, "node_preload.js" ) };

// NOTE: How long until a node that couldn't be reached is tried again - every five seconds for the first minute, then less often, to every
// thirty, as its pages do ("reconnect_wait_ms( )" in "chat_parse.js").
const c_wait_first_ms = 5000;
const c_wait_longest_ms = 30000;
const c_wait_tries_each = 12;

var g_node = "";
var g_tray = null;
var g_user = "";
var g_unread = 0;
var g_window = null;
var g_ringing = "";
var g_waiting = null;
var g_quitting = false;
var g_starting = false;
var g_quit_ready = false;
var g_start_window = null;
var g_unread_by_window = new WeakMap( );

// NOTE: The app's settings, kept where Electron keeps its data for it - the node chosen ("node"), whether closing the window keeps
// it running in the tray ("close_to_tray", unless turned off) and whether that has been said ("tray_told").
function config_path( )
{
   return path.join( app.getPath( "userData" ), "config.json" );
}

function read_config( )
{
   try
   {
      var config = JSON.parse( fs.readFileSync( config_path( ), "utf8" ) );

      return ( config && ( typeof config === "object" ) ) ? config : { };
   }
   catch( e )
   {
      return { };
   }
}

function write_config( changes )
{
   var config = Object.assign( read_config( ), changes );

   fs.mkdirSync( path.dirname( config_path( ) ), { recursive: true } );
   fs.writeFileSync( config_path( ), JSON.stringify( config, null, 3 ) + "\n" );
}

function read_node( )
{
   return node_origin( read_config( ).node );
}

function write_node( node )
{
   write_config( { node: node } );
}

function closes_to_tray( )
{
   return read_config( ).close_to_tray !== false;
}

function is_local_host( host )
{
   return ( host === "localhost" ) || ( host === "127.0.0.1" ) || ( host === "[::1]" );
}

// NOTE: A node's address as an origin, "" if it can't be one. Typed without "https://" it is taken - or "http://" for this machine,
// as the development container is. Anything after the host is dropped: the app opens the node's own Home.
function node_origin( text )
{
   var typed = String( text || "" ).trim( );

   if( typed === "" )
      return "";

   if( !/^[a-z][a-z0-9+.-]*:\/\//i.test( typed ) )
      typed = ( is_local_host( typed.split( /[:/]/ )[ 0 ].toLowerCase( ) ) ? "http://" : "https://" ) + typed;

   try
   {
      var url = new URL( typed );

      if( ( url.protocol !== "https:" ) && ( url.protocol !== "http:" ) )
         return "";

      return url.origin;
   }
   catch( e )
   {
      return "";
   }
}

// NOTE: Whether "url" is one of the node's own pages - its origin exactly.
function is_node_url( url )
{
   try
   {
      return ( g_node !== "" ) && ( new URL( url ).origin === g_node );
   }
   catch( e )
   {
      return false;
   }
}

// NOTE: "name" with who is signed in and the node's domain after it (2026-12-24: "CIYAM | User (domain.org)") - the app can be running once
// for each of two nodes, and nothing else tells their windows and trays apart.
function with_user( name )
{
   try
   {
      return name + ( ( g_user !== "" ) ? ( " | " + g_user ) : "" ) + " (" + new URL( g_node ).hostname + ")";
   }
   catch( e )
   {
      return name;
   }
}

// NOTE: A window's title from its page's - the count of what waits in the chat kept in front of it. The app's own window is "CIYAM" whichever
// page it is on; one a page opened, as a call or the console, is named by its page.
function window_title( title, by_page )
{
   var count = ( /^[(][^)]+[)] /.exec( title ) || [ "" ] )[ 0 ];

   return count + with_user( by_page ? title.slice( count.length ) : "CIYAM" );
}

// NOTE: Each window and the tray named again, as who is signed in changes.
function name_windows( )
{
   BrowserWindow.getAllWindows( ).forEach( function( named )
   {
      if( is_node_url( named.webContents.getURL( ) ) )
         named.setTitle( window_title( named.webContents.getTitle( ), named !== g_window ) );
   } );

   name_tray( );

   build_menus( );
}

// NOTE: The tray's tip is the window's title, with how many messages wait even where the page's own title doesn't say - but who is calling,
// while a call rings.
function name_tray( )
{
   if( g_tray === null )
      return;

   var said = ( g_window !== null ) ? g_window.getTitle( ) : with_user( "CIYAM" );

   if( g_unread > 0 )
      said = "(" + ( ( g_unread > 99 ) ? "99+" : g_unread ) + ") " + with_user( "CIYAM" );

   g_tray.setToolTip( ( g_ringing !== "" ) ? g_ringing : said );
}

// NOTE: The tray's icon has a dot while a message waits (2026-12-26), to tell which of two apps running has it. The chat counts
// for them all where the app's window is on it; elsewhere the most any window says, as a call's own window has the chat in it (found by
// review: its conversation, closed there and read in the chat, was still counted). One closed says nothing.
function show_unread( )
{
   var most = 0;
   var chat = ( g_window !== null ) && !g_window.isDestroyed( ) && g_window.webContents.getURL( ).startsWith( g_node + c_chat_page );

   BrowserWindow.getAllWindows( ).forEach( function( shown )
   {
      if( !chat || ( shown === g_window ) )
         most = Math.max( most, g_unread_by_window.get( shown ) || 0 );
   } );

   if( most === g_unread )
      return;

   var changed = ( most > 0 ) !== ( g_unread > 0 );

   g_unread = most;

   if( changed && ( g_tray !== null ) )
      g_tray.setImage( tray_image( most > 0 ) );

   name_tray( );
}

// NOTE: A link away from the node goes to the system's browser - a web address only, anything else nowhere.
function open_outside( url )
{
   try
   {
      var protocol = new URL( url ).protocol;

      if( ( protocol === "https:" ) || ( protocol === "http:" ) )
         shell.openExternal( url );
   }
   catch( e )
   {
   }
}

// NOTE: Whether the node answers at "node" as a node does - "" if it does, else what to say. Its Home asked for, as the app will.
async function node_answers( node )
{
   var stop = new AbortController( );
   var timer = setTimeout( function( ) { stop.abort( ); }, c_node_check_ms );

   try
   {
      var response = await session.fromPartition( c_partition ).fetch( node + c_home_page,
       { signal: stop.signal, cache: "no-store", redirect: "manual" } );

      // NOTE: Sent on elsewhere - the window would be kept from following it, and show nothing.
      if( ( response.type === "opaqueredirect" ) || ( ( response.status >= 300 ) && ( response.status < 400 ) ) )
         return "That address sends you on to another - give that one instead.";

      return response.ok ? "" : ( "That address answered, but not as a node (" + response.status + ")." );
   }
   catch( e )
   {
      var said = String( ( e && e.message ) || e );

      if( /CERT|SSL/i.test( said ) )
         return "The node's certificate isn't trusted.";

      return stop.signal.aborted ? "The node didn't answer in time." : "The node couldn't be reached.";
   }
   finally
   {
      clearTimeout( timer );
   }
}

// NOTE: Kept to the node - a page leaving it is stopped and the link opened in the browser instead; a window opened by the node's
// pages (the console popped out) is the app's, with the same settings, and anything else goes to the browser.
function guard_contents( contents )
{
   contents.on( "will-navigate", function( event, url )
   {
      if( !is_node_url( url ) )
      {
         event.preventDefault( );

         open_outside( url );
      }
   } );

   contents.on( "will-redirect", function( event, url )
   {
      if( !is_node_url( url ) )
         event.preventDefault( );
   } );

   // NOTE: A frame in a page (the console's drawer) kept to the node too - the page itself is "will-navigate"'s.
   contents.on( "will-frame-navigate", function( event )
   {
      if( !event.isMainFrame && !is_node_url( event.url ) )
         event.preventDefault( );
   } );

   contents.setWindowOpenHandler( function( details )
   {
      if( is_node_url( details.url ) )
         return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: app_icon( ),
          webPreferences: c_web_preferences } };

      open_outside( details.url );

      return { action: "deny" };
   } );

   contents.on( "did-create-window", function( child )
   {
      guard_contents( child.webContents );

      // NOTE: One a page opened, as the console by itself - named by the page (found by review).
      child.on( "page-title-updated", function( event, title )
      {
         event.preventDefault( );

         child.setTitle( window_title( title, true ) );
      } );
   } );
}

// NOTE: What the node's pages may do, and sharing the screen - set once, for the app's own storage.
function guard_session( )
{
   var node_session = session.fromPartition( c_partition );

   session.fromPartition( c_start_partition ).setPermissionRequestHandler( function( contents, permission, callback ) { callback( false ); } );
   session.fromPartition( c_start_partition ).setPermissionCheckHandler( function( ) { return false; } );

   node_session.setPermissionRequestHandler( function( contents, permission, callback, details )
   {
      callback( c_allowed_permissions.includes( permission ) && is_node_url( details.requestingUrl || contents.getURL( ) ) );
   } );

   node_session.setPermissionCheckHandler( function( contents, permission, origin )
   {
      return c_allowed_permissions.includes( permission ) && is_node_url( origin );
   } );

   // NOTE: Nothing is shared until the app answers (2026-12-18 - without this the call's Share does nothing). On Wayland the
   // system's own picker has already asked, so there is one source; otherwise each screen and window is offered as a button.
   node_session.setDisplayMediaRequestHandler( async function( request, callback )
   {
      if( !is_node_url( request.securityOrigin ) || !request.videoRequested )
      {
         callback( null );

         return;
      }

      try
      {
         var sources = await desktopCapturer.getSources( { types: [ "screen", "window" ] } );

         if( sources.length > c_most_shared_sources )
            sources = sources.slice( 0, c_most_shared_sources );

         if( sources.length <= 1 )
         {
            callback( sources.length ? { video: sources[ 0 ] } : null );

            return;
         }

         var names = sources.map( function( source ) { return source.name; } );
         var chosen = await dialog.showMessageBox( g_window, { type: "question", title: "Share your screen",
          message: "Share which screen or window?", buttons: names.concat( [ "Cancel" ] ), cancelId: names.length, noLink: true } );

         callback( ( chosen.response < names.length ) ? { video: sources[ chosen.response ] } : null );
      }
      catch( e )
      {
         callback( null );
      }
   } );
}

// NOTE: The node's apps' icon ("app_icon_512.png" in "webui"), a copy of its own so the app's folder can be used by itself - without
// one there is no tray (2026-12-22).
function app_icon( )
{
   var icon = path.join( __dirname, "icon.png" );

   return fs.existsSync( icon ) ? icon : undefined;
}

function show_window( )
{
   var shown = ( g_start_window !== null ) ? g_start_window : g_window;

   if( shown !== null )
   {
      if( shown.isMinimized( ) )
         shown.restore( );

      shown.show( );
      shown.focus( );
   }
}

// NOTE: The app's own first page, asking for the node - with the node so far, and what went wrong with it, if anything.
function open_start_window( node, said )
{
   if( g_start_window !== null )
   {
      show_window( );

      return;
   }

   g_start_window = new BrowserWindow( { width: 520, height: 420, resizable: false, title: "CIYAM", icon: app_icon( ),
    autoHideMenuBar: true, show: false, webPreferences: { partition: c_start_partition, contextIsolation: true, sandbox: true,
    nodeIntegration: false, preload: path.join( __dirname, "start_preload.js" ) } } );

   g_start_window.webContents.on( "will-navigate", function( event ) { event.preventDefault( ); } );
   g_start_window.webContents.setWindowOpenHandler( function( ) { return { action: "deny" }; } );

   g_start_window.once( "ready-to-show", function( ) { g_start_window.show( ); } );

   g_start_window.on( "closed", function( )
   {
      g_start_window = null;

      // NOTE: Closed without a node chosen, and no node's window, or one still waited for out of sight - nothing left to show.
      if( ( g_window === null ) || ( g_waiting !== null ) )
         app.quit( );
   } );

   g_start_window.loadFile( path.join( __dirname, "start.html" ), { query: { node: node || "", said: said || "" } } );
}

// NOTE: The node couldn't be reached for "failed" to load "url" (2026-12-25: it was closed, and the node to be opened again by hand) - kept
// out of sight with what its page had, and tried again until the node answers. The first page is shown meanwhile, to change node.
function wait_for_node( failed, url, said )
{
   if( g_waiting === null )
      g_waiting = { failed: failed, url: url, tries: 0, timer: null, held: false };

   failed.hide( );

   if( g_start_window === null )
      open_start_window( g_node, "The node couldn't be reached (" + said + ") - trying again…" );

   var wait_ms = Math.min( c_wait_longest_ms, c_wait_first_ms * Math.pow( 2, Math.floor( g_waiting.tries / c_wait_tries_each ) ) );

   g_waiting.timer = setTimeout( try_waiting, wait_ms );
}

async function try_waiting( )
{
   var waiting = g_waiting;

   if( ( waiting === null ) || waiting.held )
      return;

   clearTimeout( waiting.timer );

   waiting.tries++;

   var answers = ( await node_answers( g_node ) === "" );

   if( ( g_waiting !== waiting ) || waiting.held )
      return;

   // NOTE: Another went ahead of this one, as the computer woke.
   clearTimeout( waiting.timer );

   if( answers )
      load_waiting( );
   else
      wait_for_node( waiting.failed, waiting.url, "" );
}

// NOTE: The page loaded again - not reached after all, "did-fail-load" waits for it again.
async function load_waiting( )
{
   var waiting = g_waiting;

   waiting.timer = null;

   try
   {
      await waiting.failed.loadURL( waiting.url );
   }
   catch( e )
   {
      // NOTE: Given up for another load, which "did-fail-load" says nothing of - waited for still.
      if( ( g_waiting === waiting ) && ( waiting.timer === null ) && !waiting.failed.isDestroyed( ) )
         wait_for_node( waiting.failed, waiting.url, "" );

      return;
   }

   if( g_waiting !== waiting )
      return;

   stop_waiting( );

   waiting.failed.show( );

   if( g_start_window !== null )
      g_start_window.destroy( );
}

function stop_waiting( )
{
   if( g_waiting !== null )
      clearTimeout( g_waiting.timer );

   g_waiting = null;
}

// NOTE: The node's own Home, in the app's window. Not reached, it is waited for ("wait_for_node( )").
function open_node_window( )
{
   g_user = "";
   g_starting = true;

   g_window = new BrowserWindow( { width: 1280, height: 860, minWidth: 360, minHeight: 480, title: with_user( "CIYAM" ), icon: app_icon( ),
    autoHideMenuBar: true, show: false, webPreferences: c_web_preferences } );

   guard_contents( g_window.webContents );

   // NOTE: The tray's menu names the node.
   build_menus( );

   g_window.once( "ready-to-show", function( )
   {
      if( ( g_waiting === null ) && !mine.isDestroyed( ) )
         mine.show( );
   } );

   // NOTE: Only if it is still the window - one closed as another replaces it ("choose_node( )") leaves the new one be.
   var mine = g_window;

   g_window.on( "close", function( event )
   {
      close_window( event, mine );
   } );

   g_window.on( "page-title-updated", function( event, title )
   {
      event.preventDefault( );

      mine.setTitle( window_title( title, false ) );

      if( g_window === mine )
         name_tray( );
   } );

   // NOTE: F5 reloads the page, as in a browser (2026-12-22: only Ctrl+R did, from the View menu) - whatever it lists brought up to
   // date; with Ctrl or Shift, past what the browser keeps ("app_worker.js").
   g_window.webContents.on( "before-input-event", function( event, input )
   {
      if( ( input.type !== "keyDown" ) || ( input.key !== "F5" ) || input.alt || input.meta )
         return;

      event.preventDefault( );

      // NOTE: Held down, once only.
      if( input.isAutoRepeat )
         return;

      if( input.control || input.shift )
         mine.webContents.reloadIgnoringCache( );
      else
         mine.webContents.reload( );
   } );

   g_window.on( "closed", function( )
   {
      if( g_window === mine )
      {
         g_window = null;
         g_ringing = "";
      }
   } );

   g_window.webContents.on( "did-fail-load", function( event, code, description, url, is_main_frame )
   {
      // NOTE: -3 is a load given up for another - not a failure.
      if( !is_main_frame || ( code === -3 ) )
         return;

      if( g_window === mine )
         wait_for_node( mine, url, description );
   } );

   g_window.loadURL( g_node + c_home_page ).catch( function( ) { } );
}

// NOTE: Run in the node's page, not here - "sign_out_window( )" sends it as text. The rail's own "Sign out": every window on the
// session told, and the session ended on the node.
async function page_sign_out( )
{
   if( ( typeof apps_sign_out_everywhere === "function" ) && ( typeof ciyam === "object" ) && ( ciyam.sessid !== "" ) )
      await apps_sign_out_everywhere( );
}

// NOTE: The node's page in "shown" signed out, if it is signed in - a session left open stays on the node (ISS-039). Waited for no
// longer than "c_quit_wait_ms".
function sign_out_window( shown )
{
   if( ( shown === null ) || shown.isDestroyed( ) || !is_node_url( shown.webContents.getURL( ) ) )
      return Promise.resolve( );

   var timer = null;

   var signed_out = shown.webContents.executeJavaScript( "( " + page_sign_out.toString( ) + " )( )" ).catch( function( ) { } );
   var waited = new Promise( function( done ) { timer = setTimeout( done, c_quit_wait_ms ); } );

   return Promise.race( [ signed_out, waited ] ).finally( function( ) { clearTimeout( timer ); } );
}

// NOTE: However Quit is asked for - the menu, the tray, "--quit", closing with the tray turned off - the node's page signs out
// first, out of sight, then the app quits.
function before_quit( event )
{
   if( g_quit_ready )
      return;

   event.preventDefault( );

   if( g_quitting )
      return;

   g_quitting = true;

   BrowserWindow.getAllWindows( ).forEach( function( shown ) { shown.hide( ); } );

   if( g_tray !== null )
      g_tray.destroy( );

   g_tray = null;

   sign_out_window( g_window ).then( function( )
   {
      g_quit_ready = true;

      app.quit( );
   } );
}

// NOTE: Whether the desktop shows the tray's icon - always on Windows and macOS. On Linux an icon can be made with nothing to show it
// (2026-12-22: Mint with MATE), so the desktop is asked, each time, as a panel can come and go. No answer is taken as no.
async function tray_shown( )
{
   if( g_tray === null )
      return false;

   if( process.platform !== "linux" )
      return true;

   for( var i = 0; i < c_tray_asks.length; i++ )
   {
      var said = await new Promise( function( resolve )
      {
         execFile( c_tray_asks[ i ][ 0 ], c_tray_asks[ i ][ 1 ], { timeout: c_tray_ask_ms }, function( error, output )
         {
            resolve( error ? "" : String( output ) );
         } );
      } );

      if( /\btrue\b/.test( said ) )
         return true;
   }

   return false;
}

// NOTE: Closing the node's window keeps the app running in the tray, so calls and messages still reach the desktop - unless that
// is turned off, when it quits as Quit does. Minimised instead where no tray shows it, as hidden it would seem gone. The first time,
// it says so, with the choice to quit on closing instead.
async function close_window( event, closing )
{
   if( g_quitting )
      return;

   event.preventDefault( );

   if( !closes_to_tray( ) )
   {
      app.quit( );

      return;
   }

   var in_tray = await tray_shown( );

   // NOTE: Quit, or the window gone, while the desktop was asked.
   if( g_quitting || closing.isDestroyed( ) )
      return;

   if( in_tray )
      closing.hide( );
   else
      closing.minimize( );

   if( !read_config( ).tray_told )
      tell_tray( in_tray );
}

async function tell_tray( in_tray )
{
   write_config( { tray_told: true } );

   var chosen = await dialog.showMessageBox( { type: "info", title: "CIYAM",
    message: in_tray ? "CIYAM is still running in the tray." : "CIYAM is still running, minimised.",
    detail: "Calls and messages still reach you. Quit from the " + ( in_tray ? "tray" : "CIYAM menu (Alt shows it)" ) + " to sign out.",
    buttons: [ "Keep running", "Quit on close" ], defaultId: 0, cancelId: 0, noLink: true } );

   if( chosen.response === 1 )
   {
      write_config( { close_to_tray: false } );

      build_menus( );

      app.quit( );
   }
}

function toggle_close_to_tray( item )
{
   write_config( { close_to_tray: item.checked, tray_told: true } );

   build_menus( );
}

// NOTE: What a node's page asks ("node_preload.js") is heard only from the top of one of the node's own pages in one of the app's
// windows - not a frame in it, nor anything else.
function asking_window( event )
{
   var frame = event.senderFrame;

   if( !frame || ( frame.parent !== null ) || !is_node_url( frame.url ) )
      return null;

   return BrowserWindow.fromWebContents( event.sender );
}

// NOTE: A notification's click - "window.focus( )" in the page can't bring back a window hidden in the tray (2026-12-20).
function app_show( event )
{
   var asking = asking_window( event );

   if( asking === null )
      return;

   if( asking.isMinimized( ) )
      asking.restore( );

   asking.show( );
   asking.focus( );
}

// NOTE: A minimised window brought up on Linux, where "showInactive( )" leaves it minimised and "restore( )" takes the keyboard - so
// restored while it can't be given the keyboard (2026-12-22).
function restore_inactive( restoring )
{
   restoring.setFocusable( false );

   restoring.restore( );

   setTimeout( function( )
   {
      if( !restoring.isDestroyed( ) )
         restoring.setFocusable( true );
   }, c_restore_wait_ms );
}

// NOTE: A call ringing - its window brought up if hidden or minimised, without taking the keyboard from whatever is in use, and its
// taskbar button flashing until it is answered or stops ringing; the tray's tip says who is calling meanwhile.
function app_ringing( event, said )
{
   var asking = asking_window( event );

   if( asking === null )
      return;

   said = String( said || "" ).slice( 0, 200 );

   if( said === g_ringing )
      return;

   g_ringing = said;

   if( said !== "" )
   {
      if( asking.isMinimized( ) && ( process.platform === "linux" ) )
         restore_inactive( asking );
      else if( !asking.isVisible( ) || asking.isMinimized( ) )
         asking.showInactive( );

      if( !asking.isFocused( ) )
         asking.flashFrame( true );
   }
   else
      asking.flashFrame( false );

   name_tray( );
}

// NOTE: Who is signed in on the node's page, by the name it shows them by - "" for no one.
function app_user( event, name )
{
   if( asking_window( event ) === null )
      return;

   name = String( name || "" ).replace( /[^ -~\u00a0-\uffff]/g, "" ).trim( ).slice( 0, 60 );

   if( name === g_user )
      return;

   g_user = name;

   // NOTE: Signed out, nothing waits for anyone.
   if( name === "" )
   {
      g_unread_by_window = new WeakMap( );

      show_unread( );
   }

   name_windows( );
}

// NOTE: How many messages wait, as the page in one of the app's windows counts them ("show_unread( )").
function app_unread( event, count )
{
   var asking = asking_window( event );

   if( asking === null )
      return;

   if( !g_unread_by_window.has( asking ) )
      asking.once( "closed", show_unread );

   g_unread_by_window.set( asking, ( count > 0 ) ? Math.floor( count ) : 0 );

   show_unread( );
}

// NOTE: Whether the node's page is the first since the app opened it - said once, for the account last signed in to be signed in again
// ("signin_at_start( )" in "signin.js").
function app_starting( event )
{
   if( asking_window( event ) === null )
      return false;

   var starting = g_starting;

   g_starting = false;

   return starting;
}

function app_change_node( event )
{
   if( asking_window( event ) !== null )
      change_node( );
}

// NOTE: An icon file Windows takes for a shortcut - the app's icon as one 256 pixel PNG inside the ".ico" header, as Windows has
// read since Vista.
function write_icon_file( file )
{
   var png = nativeImage.createFromPath( app_icon( ) ).resize( { width: 256, height: 256 } ).toPNG( );
   var head = Buffer.alloc( 22 );

   head.writeUInt16LE( 1, 2 );
   head.writeUInt16LE( 1, 4 );
   head.writeUInt16LE( 1, 10 );
   head.writeUInt16LE( 32, 12 );
   head.writeUInt32LE( png.length, 14 );
   head.writeUInt32LE( head.length, 18 );

   fs.writeFileSync( file, Buffer.concat( [ head, png ] ) );
}

// NOTE: Run from its folder on Windows, the Start menu entry an installer would make - without one, Windows names the app's
// notifications "Electron", after the program (2026-12-20). Made for the folder it is run from, again if that changes; not for a
// run with a data folder of its own (the suites).
function make_start_entry( )
{
   if( ( process.platform !== "win32" ) || app.isPackaged || ( app.commandLine.getSwitchValue( "user-data-dir" ) !== "" )
    || ( app_icon( ) === undefined ) )
      return;

   var link = path.join( app.getPath( "appData" ), "Microsoft", "Windows", "Start Menu", "Programs", "CIYAM.lnk" );
   var args = "\"" + app.getAppPath( ) + "\"";

   try
   {
      var made = shell.readShortcutLink( link );

      if( ( made.target === process.execPath ) && ( made.args === args ) && ( made.appUserModelId === c_app_id ) )
         return;
   }
   catch( e )
   {
   }

   try
   {
      var icon = path.join( app.getPath( "userData" ), "icon.ico" );

      write_icon_file( icon );

      shell.writeShortcutLink( link, { target: process.execPath, args: args, appUserModelId: c_app_id, icon: icon, iconIndex: 0,
       description: "A CIYAM node's apps in a window of their own." } );
   }
   catch( e )
   {
   }
}

// NOTE: From the first page - the node typed checked, kept and opened; "" if it was, else what to say there.
async function choose_node( event, text )
{
   if( ( g_start_window === null ) || ( event.sender !== g_start_window.webContents ) )
      return "";

   var node = node_origin( text );

   if( node === "" )
      return "That isn't a node's address - it looks like \"node.example.org\".";

   var said = await node_answers( node );

   // NOTE: The first page closed while the node was asked - nothing to open it for.
   if( g_start_window === null )
      return "";

   if( said !== "" )
      return said;

   // NOTE: The node being waited for - its page as it was, not a new one.
   if( ( g_waiting !== null ) && ( node === g_node ) )
   {
      await load_waiting( );

      return "";
   }

   // NOTE: Not tried again while the node is changed, but still waited for until it is - the first page closed meanwhile quits, as its window
   // is out of sight.
   if( g_waiting !== null )
      g_waiting.held = true;

   // NOTE: Signed out of the node left first, as Quit does - while "g_node" is still that node.
   await sign_out_window( g_window );

   if( g_start_window === null )
      return "";

   stop_waiting( );

   g_node = node;

   write_node( node );

   if( ( g_window !== null ) && !g_window.isDestroyed( ) )
      g_window.destroy( );

   open_node_window( );

   g_start_window.destroy( );

   return "";
}

function change_node( )
{
   open_start_window( g_node, "" );
}

// NOTE: The app's own items - in its menu and the tray's alike.
function app_items( in_tray )
{
   return [ { label: "Change node…", click: change_node },
    { label: "Keep running when closed", type: "checkbox", checked: closes_to_tray( ), click: toggle_close_to_tray },
    { type: "separator" }, { label: "Quit", accelerator: in_tray ? undefined : "CmdOrCtrl+Q", click: function( ) { app.quit( ); } } ];
}

// NOTE: Built again whenever "Keep running when closed" changes, so each shows it as it is.
function build_menus( )
{
   Menu.setApplicationMenu( Menu.buildFromTemplate( [
      { label: "CIYAM", submenu: app_items( false ) },
      { role: "editMenu" },
      { label: "View", submenu: [ { role: "reload" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" },
       { type: "separator" }, { role: "togglefullscreen" }, { role: "toggleDevTools" } ] } ] ) );

   if( g_tray !== null )
      g_tray.setContextMenu( Menu.buildFromTemplate( [ { label: "Show " + with_user( "CIYAM" ), click: show_window }, { type: "separator" } ]
       .concat( app_items( true ) ) ) );
}

// NOTE: The mark alone, filling it, with a thin dark edge to be seen on a light panel (2026-12-23) - the app's icon has it at half the size
// on a dark square, and looked tiny beside the others on a dark panel. The app's icon if it is missing.
function tray_icon( )
{
   var icon = path.join( __dirname, "tray_icon.png" );

   return fs.existsSync( icon ) ? icon : app_icon( );
}

// NOTE: The icon as the tray takes it - with a dot on it for messages waiting ("tray_icon_unread.png").
function tray_image( unread )
{
   var dotted = path.join( __dirname, "tray_icon_unread.png" );
   var icon = ( unread && fs.existsSync( dotted ) ) ? dotted : tray_icon( );

   return nativeImage.createFromPath( icon ).resize( { width: c_tray_icon_size, height: c_tray_icon_size, quality: "best" } );
}

// NOTE: On Linux the tray is an AppIndicator - Ubuntu and KDE show one, a plain GNOME or MATE may not, so closing asks first
// ("tray_shown( )"). Starting the app again shows the window too. A click shows it where the system passes one on.
function build_tray( )
{
   if( tray_icon( ) === undefined )
      return;

   try
   {
      g_tray = new Tray( tray_image( g_unread > 0 ) );
   }
   catch( e )
   {
      g_tray = null;

      return;
   }

   name_tray( );

   g_tray.on( "click", show_window );
}

// NOTE: Started again, the first window is shown - or with "--quit", the app quits, signing out (from a script, or where there is no
// tray to quit from).
function second_instance( event, argv )
{
   if( argv.includes( "--quit" ) )
      app.quit( );
   else
      show_window( );
}

// NOTE: "--user-data-dir=<folder>" keeps the app's data there instead (the suites, one fresh each); "--node=<address>" opens that
// node without asking, and keeps it; "--quit" quits one running, and is all it does.
function start( )
{
   if( app.commandLine.hasSwitch( "quit" ) )
   {
      app.quit( );

      return;
   }

   if( process.platform === "win32" )
   {
      app.setAppUserModelId( c_app_id );

      make_start_entry( );
   }

   build_tray( );
   build_menus( );
   guard_session( );

   ipcMain.handle( "choose_node", choose_node );
   ipcMain.handle( "app_starting", app_starting );

   powerMonitor.on( "resume", try_waiting );

   ipcMain.on( "app_show", app_show );
   ipcMain.on( "app_user", app_user );
   ipcMain.on( "app_unread", app_unread );
   ipcMain.on( "app_ringing", app_ringing );
   ipcMain.on( "app_change_node", app_change_node );

   var given = node_origin( app.commandLine.getSwitchValue( "node" ) );

   if( given !== "" )
      write_node( given );

   g_node = read_node( );

   if( g_node === "" )
      open_start_window( "", "" );
   else
      open_node_window( );
}

var data_dir = app.commandLine.getSwitchValue( "user-data-dir" );

if( data_dir !== "" )
   app.setPath( "userData", path.resolve( data_dir ) );

// NOTE: One at a time - a second would share the first's stored session and poll on it too (ISS-020); started again, the first
// window is shown instead.
if( !app.requestSingleInstanceLock( ) )
   app.quit( );
else
{
   app.on( "before-quit", before_quit );
   app.on( "second-instance", second_instance );

   app.on( "window-all-closed", function( ) { app.quit( ); } );

   app.whenReady( ).then( start );
}
