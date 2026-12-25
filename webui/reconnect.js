// Copyright (c) 2026 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: The connection to the node lost and found again (2026-12-25: a computer waking, or its WiFi gone for a while) - shared by every
// app. A request with no answer ("on_no_answer" in "ciyam.js") has the node asked whether it is there ("/system", which needs no session);
// if not, a line over the page says so and it is tried again every so often ("reconnect_wait_ms( )" in "chat_parse.js"), and at once
// as the browser finds a network, the page is looked at again or the computer wakes. The page stays as it was, still signed in.
//
//   reconnect_watch( )         - from "signin_build( )"
//   reconnect_lost( )          - whether it is being waited for now
//   reconnect_wait( [check] )  - true once "check( )" says it is back, or false if no longer waited for ("reconnect_stop( )")
//   on_reconnected( )          - the page's own, if it has one, told as it comes back
//   reconnect_session_over( )  - the node no longer knows the session (every app's but the chat's, which sees to its own)
//   on_session_renewed( )      - the page's own, if it has one, told as it is on another
//
// Needs "chat_parse.js" and "signin.js", and the page's "ciyam".

const c_reconnect_answer_ms = 5000;

// NOTE: The time between looks at the clock, and a gap that says the computer slept - a tab out of sight has its timers slowed to one a minute.
const c_reconnect_tick_ms = 5000;
const c_reconnect_slept_ms = 90000;

// NOTE: A request waiting longer than the node ever takes, as the computer wakes, is on a connection that has gone.
const c_reconnect_stale_ms = 8000;

// NOTE: { check, tries, timer, trying, done, finish } while the node is waited for.
var g_reconnect = null;
var g_reconnect_asking = false;
var g_reconnect_ticked = Date.now( );

function reconnect_lost( )
{
   return g_reconnect !== null;
}

async function reconnect_answers( )
{
   var stop = new AbortController( );
   var timer = window.setTimeout( function( ) { stop.abort( ); }, c_reconnect_answer_ms );

   try
   {
      return ( await fetch( "/system", { cache: "no-store", signal: stop.signal } ) ).ok;
   }
   catch( e )
   {
      return false;
   }
   finally
   {
      window.clearTimeout( timer );
   }
}

// NOTE: A request had no answer - only a node that doesn't answer at all is lost. Not as the page is left, which cuts its requests off.
async function reconnect_suspect( )
{
   if( reconnect_lost( ) || g_reconnect_asking || g_signin_leaving || ( ciyam.sessid === "" ) )
      return;

   g_reconnect_asking = true;

   var answers = await reconnect_answers( );

   g_reconnect_asking = false;

   if( !answers && !g_signin_leaving && ( ciyam.sessid !== "" ) )
      reconnect_wait( );
}

function reconnect_wait( check )
{
   if( g_reconnect !== null )
      return g_reconnect.done;

   var waiting = { check: check || reconnect_answers, tries: 0, timer: null, trying: false, done: null, finish: null };

   waiting.done = new Promise( function( finish ) { waiting.finish = finish; } );

   g_reconnect = waiting;

   reconnect_show( true );
   reconnect_next( waiting );

   return waiting.done;
}

function reconnect_next( waiting )
{
   waiting.timer = window.setTimeout( function( ) { reconnect_try( waiting ); }, reconnect_wait_ms( waiting.tries ) );
}

async function reconnect_try( waiting )
{
   if( ( waiting === null ) || ( g_reconnect !== waiting ) || waiting.trying )
      return;

   window.clearTimeout( waiting.timer );

   waiting.trying = true;
   waiting.tries++;

   var found = false;

   try
   {
      found = await waiting.check( );
   }
   catch( e )
   {
   }

   waiting.trying = false;

   if( g_reconnect !== waiting )
      return;

   if( found )
      reconnect_end( true );
   else
      reconnect_next( waiting );
}

function reconnect_end( found )
{
   var waiting = g_reconnect;

   g_reconnect = null;

   window.clearTimeout( waiting.timer );

   reconnect_show( false );

   waiting.finish( found );

   if( found && ( ciyam.sessid !== "" ) && ( typeof on_reconnected === "function" ) )
      on_reconnected( );
}

function reconnect_stop( )
{
   if( g_reconnect !== null )
      reconnect_end( false );
}

// NOTE: The line over the page - not in a page within another (an app over the chat, the console's drawer), as the one around it says so.
function reconnect_show( shown )
{
   var line = document.getElementById( "reconnect_line" );

   if( !shown || ( window !== window.top ) )
   {
      if( line !== null )
         line.remove( );

      return;
   }

   if( line === null )
   {
      line = document.createElement( "div" );

      line.id = "reconnect_line";
      line.className = "reconnect-line";
      line.setAttribute( "role", "status" );
      line.textContent = "Connection lost - trying again…";

      document.body.appendChild( line );
   }
}

// NOTE: As the browser finds a network, the page is looked at again, or the computer wakes - lost, it is tried at once.
function reconnect_now( )
{
   if( reconnect_lost( ) )
      reconnect_try( g_reconnect );
}

function reconnect_tick( )
{
   var gap = Date.now( ) - g_reconnect_ticked;

   g_reconnect_ticked = Date.now( );

   if( gap < c_reconnect_slept_ms )
      return;

   ciyam.give_up( c_reconnect_stale_ms );

   reconnect_now( );
}

function reconnect_watch( )
{
   ciyam.on_no_answer = reconnect_suspect;

   window.setInterval( reconnect_tick, c_reconnect_tick_ms );

   window.addEventListener( "focus", reconnect_now );

   window.addEventListener( "online", function( )
   {
      ciyam.give_up( c_reconnect_stale_ms );

      reconnect_now( );
   } );

   document.addEventListener( "visibilitychange", function( )
   {
      if( !document.hidden )
         reconnect_now( );
   } );
}

var g_reconnect_renewing = false;

// NOTE: On another session where the page is ("signin_renew( )"), so nothing typed is lost - or signed out, the card saying why. A console on
// another page's only takes that page's, once it has it, and an app over the chat leaves signing out to the chat.
async function reconnect_session_over( )
{
   if( g_reconnect_renewing || ( ciyam.sessid === "" ) )
      return;

   g_reconnect_renewing = true;

   var linked = !!( g_apps_options.linked && g_apps_options.linked( ) );

   try
   {
      if( await signin_renew( ciyam.access, ciyam.sessid, linked ) )
      {
         if( !linked )
            signin_keep_session( );

         apps_refresh( );

         if( typeof on_session_renewed === "function" )
            on_session_renewed( );

         if( typeof on_reconnected === "function" )
            on_reconnected( );
      }
      else if( ( g_signin_refused !== "" ) && ( apps_under( ) === null ) && g_apps_options.signed_out )
      {
         await g_apps_options.signed_out( );

         signin_say_refused( );
      }
   }
   finally
   {
      g_reconnect_renewing = false;
   }
}
