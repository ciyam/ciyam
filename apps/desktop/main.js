// Copyright (c) 2026 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: The desktop app - a node's own pages, unchanged, in a window of their own. Everything it adds is here, in the main process:
// which node (asked the first time, "start.html"), links kept to it, what its pages may be allowed and sharing the screen. The pages
// get no Node at all and no preload; only the app's own first page has one ("start_preload.js").

"use strict";

const { app, Menu, shell, dialog, ipcMain, session, BrowserWindow, desktopCapturer } = require( "electron" );
const fs = require( "fs" );
const path = require( "path" );

// NOTE: Its own storage, apart from any browser's - so to the node it is a new device, signed in once with the PIN as a new browser
// is. Each node is an origin of its own in it, with its own saved accounts.
const c_partition = "persist:ciyam";

// NOTE: The first page's own storage, apart from the node's - nothing it may be allowed.
const c_start_partition = "ciyam-start";

// NOTE: The page a node opens on, and how long it has to answer when it is first chosen.
const c_home_page = "/home.html";
const c_node_check_ms = 8000;

// NOTE: All the node's pages may be allowed - calls (the camera and microphone, sharing the screen, choosing a speaker), alerts, full
// screen, Copy, and keeping the screen on in a call. Anything else is refused, and nothing at all to any other origin.
const c_allowed_permissions = [ "media", "fullscreen", "notifications", "display-capture", "screen-wake-lock", "speaker-selection",
 "clipboard-sanitized-write" ];

// NOTE: The most screens and windows offered to share - each a button.
const c_most_shared_sources = 8;

// NOTE: Spelling checked by the system's own on Windows and macOS; on Linux Electron would fetch its dictionaries from elsewhere, so
// none there - nothing is asked of anywhere but the node.
const c_web_preferences = { partition: c_partition, contextIsolation: true, sandbox: true, nodeIntegration: false,
 spellcheck: ( process.platform !== "linux" ), backgroundThrottling: false, autoplayPolicy: "no-user-gesture-required" };

var g_node = "";
var g_window = null;
var g_start_window = null;

// NOTE: The app's settings, kept where Electron keeps its data for it - only the node chosen, for now.
function config_path( )
{
   return path.join( app.getPath( "userData" ), "config.json" );
}

function read_node( )
{
   try
   {
      return node_origin( JSON.parse( fs.readFileSync( config_path( ), "utf8" ) ).node );
   }
   catch( e )
   {
      return "";
   }
}

function write_node( node )
{
   fs.mkdirSync( path.dirname( config_path( ) ), { recursive: true } );
   fs.writeFileSync( config_path( ), JSON.stringify( { node: node }, null, 3 ) + "\n" );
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

// NOTE: The icon the node's apps already have, while the app is run from its folder; built, it comes with the app.
function app_icon( )
{
   var icon = path.join( __dirname, "icon.png" );

   if( !fs.existsSync( icon ) )
      icon = path.join( __dirname, "..", "..", "webui", "app_icon_512.png" );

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

      // NOTE: Closed without a node chosen, and no node's window - nothing left to show.
      if( g_window === null )
         app.quit( );
   } );

   g_start_window.loadFile( path.join( __dirname, "start.html" ), { query: { node: node || "", said: said || "" } } );
}

// NOTE: The node's own Home, in the app's window. Not reached, the first page again, saying so - to try again or change node.
function open_node_window( )
{
   g_window = new BrowserWindow( { width: 1280, height: 860, minWidth: 360, minHeight: 480, title: "CIYAM", icon: app_icon( ),
    autoHideMenuBar: true, show: false, webPreferences: c_web_preferences } );

   guard_contents( g_window.webContents );

   g_window.once( "ready-to-show", function( ) { g_window.show( ); } );

   // NOTE: Only if it is still the window - one closed as another replaces it ("choose_node( )") leaves the new one be.
   var mine = g_window;

   g_window.on( "closed", function( )
   {
      if( g_window === mine )
         g_window = null;
   } );

   g_window.webContents.on( "did-fail-load", function( event, code, description, url, is_main_frame )
   {
      // NOTE: -3 is a load given up for another - not a failure.
      if( !is_main_frame || ( code === -3 ) )
         return;

      var failed = g_window;

      open_start_window( g_node, "The node couldn't be reached (" + description + ")." );

      failed.destroy( );
   } );

   g_window.loadURL( g_node + c_home_page );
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

   g_node = node;

   write_node( node );

   if( g_window !== null )
      g_window.destroy( );

   open_node_window( );

   g_start_window.destroy( );

   return "";
}

function change_node( )
{
   open_start_window( g_node, "" );
}

function build_menu( )
{
   Menu.setApplicationMenu( Menu.buildFromTemplate( [
      { label: "CIYAM", submenu: [ { label: "Change node…", click: change_node }, { type: "separator" }, { role: "quit" } ] },
      { role: "editMenu" },
      { label: "View", submenu: [ { role: "reload" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" },
       { type: "separator" }, { role: "togglefullscreen" }, { role: "toggleDevTools" } ] } ] ) );
}

// NOTE: "--user-data-dir=<folder>" keeps the app's data there instead (the suites, one fresh each); "--node=<address>" opens that
// node without asking, and keeps it.
function start( )
{
   if( process.platform === "win32" )
      app.setAppUserModelId( "org.ciyam.desktop" );

   build_menu( );
   guard_session( );

   ipcMain.handle( "choose_node", choose_node );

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
   app.on( "second-instance", show_window );

   app.on( "window-all-closed", function( ) { app.quit( ); } );

   app.whenReady( ).then( start );
}
