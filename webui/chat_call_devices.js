// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: A call's devices and its menus (2026-12-16: a call's sound didn't reach the other side, and there was no way to see which
// microphone it used). The arrow by Mute chooses the microphone - its level shown under it, and said when it hears nothing at all -
// and, where the browser can, the speaker; the arrow by Camera the camera. A choice is made at once, in the call, and kept for the next
// in this browser. Through LiveKit its own "switchActiveDevice( )" changes it; peer to peer the new track takes the old one's place in
// the connection. More ("do_call_more( )") offers the corner's buttons again, and a group call's Technical details.
//
// The speaker chosen is the one for voice messages too, its list opened from their player ("chat_voice.js", 2026-12-28).

const c_call_devices_key = "cws.call_devices";

// NOTE: The level read this often while the menu is open, and how long a microphone that hears nothing at all is left before the
// arrow by Mute is marked.
const c_call_level_ms = 100;
const c_call_silent_ms = 5000;

// NOTE: The menu open - "{ menu, button, kind, timer }", "kind" "audio", "video", "speaker" (a voice message's), "how" or "more".
var g_call_pop = null;

// NOTE: The microphone's level - "{ track, context, source, analyser, data, peak, heard_at }", from a copy of its track, so nothing
// of the call itself is touched.
var g_call_level = null;

// NOTE: Everything a call's buttons hold of their markup's line breaks taken out, once - so a button's text is its word alone.
function install_call_controls( )
{
   document.querySelectorAll( ".chat-call .chat-call-actions .chat-call-btn, .chat-call .chat-call-corner .chat-call-btn" )
    .forEach( call_controls_tidy );

   document.addEventListener( "pointerdown", function( event )
   {
      if( ( g_call_pop !== null ) && !g_call_pop.menu.contains( event.target ) && !g_call_pop.button.contains( event.target ) )
         call_pop_close( null );
   }, true );

   // NOTE: Before the call's own Escape, which leaves full screen.
   document.addEventListener( "keydown", call_pop_keys, true );

   // NOTE: One over the page itself follows what it was opened from.
   document.addEventListener( "scroll", function( event )
   {
      if( ( g_call_pop !== null ) && ( g_call_pop.kind === "speaker" ) && !g_call_pop.menu.contains( event.target ) )
         call_pop_follow( );
   }, true );

   window.addEventListener( "resize", call_pop_follow );

   if( navigator.mediaDevices && navigator.mediaDevices.addEventListener )
      navigator.mediaDevices.addEventListener( "devicechange", function( )
      {
         if( ( g_call_pop !== null ) && [ "audio", "video", "speaker" ].includes( g_call_pop.kind ) )
            call_devices_fill( );
      } );
}

function call_controls_tidy( node )
{
   Array.from( node.childNodes ).forEach( function( child )
   {
      if( ( child.nodeType === Node.TEXT_NODE ) && ( child.textContent.trim( ) === "" ) )
         child.remove( );
      else if( child.nodeType === Node.ELEMENT_NODE )
         call_controls_tidy( child );
   } );
}

// ---- What is kept

function call_devices_saved( )
{
   try
   {
      return call_devices_parse( localStorage.getItem( c_call_devices_key ) );
   }
   catch( e )
   {
      return { };
   }
}

function call_devices_save( kind, id )
{
   var saved = call_devices_saved( );

   saved[ kind ] = id;

   try
   {
      localStorage.setItem( c_call_devices_key, JSON.stringify( saved ) );
   }
   catch( e )
   {
   }
}

// NOTE: What a call asks the browser for - the device kept for it, if any, wanted but not insisted on, so one gone since is no matter.
function call_devices_wanted( kind, asked )
{
   var id = call_devices_saved( )[ kind ];

   if( !id )
      return asked;

   return Object.assign( { }, ( asked === true ) ? { } : asked, { deviceId: { ideal: id } } );
}

// ---- The call they are for

// NOTE: The LiveKit room of the call going, or null - a group call's, else one through LiveKit with one other.
function call_devices_room( )
{
   if( ( g_group_call !== null ) && g_group_call.connected )
      return g_group_call.lk;

   return ( ( g_call !== null ) && g_call.lk ) ? g_call.lk : null;
}

// NOTE: A call peer to peer, going, or null.
function call_devices_direct( )
{
   return ( ( g_call !== null ) && !g_call.lk && g_call.local ) ? g_call : null;
}

// NOTE: The call going, either kind, or null - for whether its kept devices were asked for yet.
function call_devices_call( )
{
   if( ( g_group_call !== null ) && g_group_call.connected )
      return g_group_call;

   return ( ( g_call !== null ) && ( g_call.state === "in-call" ) ) ? g_call : null;
}

function call_devices_mute_button( )
{
   return document.getElementById( ( ( g_group_call !== null ) && g_group_call.connected ) ? "group_call_mute" : "call_mute" );
}

// NOTE: The call's own microphone ("audio") or camera ("video") track, or null.
function call_devices_track( kind )
{
   var room = call_devices_room( );

   if( room !== null )
   {
      var sources = LivekitClient.Track.Source;
      var published = room.localParticipant.getTrackPublication( ( kind === "audio" ) ? sources.Microphone : sources.Camera );

      return ( published && published.track ) ? published.track.mediaStreamTrack : null;
   }

   var call = call_devices_direct( );

   if( call === null )
      return null;

   var tracks = ( kind === "audio" ) ? call.local.getAudioTracks( ) : call.local.getVideoTracks( );

   return ( tracks.length > 0 ) ? tracks[ 0 ] : null;
}

// NOTE: The id of the device in use of a kind - "" for the speaker the browser chose.
function call_devices_in_use( kind )
{
   if( kind === "audiooutput" )
   {
      var room = call_devices_room( );

      if( room !== null )
         return room.getActiveDevice( "audiooutput" ) || "";

      return document.getElementById( "call_remote" ).sinkId || "";
   }

   var track = call_devices_track( ( kind === "audioinput" ) ? "audio" : "video" );
   var settings = ( ( track !== null ) && track.getSettings ) ? track.getSettings( ) : { };

   return settings.deviceId || "";
}

// NOTE: Where the browser lets a page choose where the sound plays - Chrome, Edge, Firefox, and Safari on an up to date iPhone
// (2026-12-16); not an older Safari.
function call_devices_can_choose_speaker( )
{
   return ( typeof HTMLMediaElement !== "undefined" ) && ( "setSinkId" in HTMLMediaElement.prototype );
}

// ---- Choosing

const c_call_devices_failed = { audioinput: "That microphone couldn't be used - the browser may not allow it, or it's in use.",
 audiooutput: "The sound couldn't be moved to that speaker.", videoinput: "That camera couldn't be used - it may be in use elsewhere." };

// NOTE: A speaker is let go before it is chosen - the browser does nothing for the one it was last given, and the sound may not be there
// (2026-12-28: a speaker chosen in a call and the sound not moved).
// - each as "{ sound, was }", to be put back if the new one can't be used.
async function call_devices_speaker_let_go( )
{
   // NOTE: Not a picture with no sound of its own (through LiveKit) - the browser refuses that.
   var sounds = Array.from( document.querySelectorAll( "#call_remote, #call_audio audio, #group_call_audio audio" ) ).filter( function( sound )
   {
      return !!sound.srcObject && ( sound.srcObject.getAudioTracks( ).length > 0 );
   } );

   var moved = sounds.map( function( sound ) { return { sound: sound, was: sound.sinkId || "" }; } );

   await Promise.all( sounds.map( function( sound ) { return sound.setSinkId( "" ).catch( function( ) { } ); } ) );

   return moved;
}

async function call_devices_choose( kind, id )
{
   var room = call_devices_room( );
   var moved = [ ];
   var done = true;

   try
   {
      if( kind === "audiooutput" )
         moved = await call_devices_speaker_let_go( );

      if( room !== null )
         done = ( await room.switchActiveDevice( kind, id ) ) !== false;
      else if( call_devices_direct( ) !== null )
         await call_devices_direct_switch( kind, id );
   }
   catch( e )
   {
      done = false;
   }

   if( done )
      call_devices_save( kind, id );
   else
   {
      moved.forEach( function( each ) { each.sound.setSinkId( each.was ).catch( function( ) { } ); } );

      show_alert( c_call_devices_failed[ kind ], "is-info" );
   }

   // NOTE: A new microphone's level read afresh.
   if( kind === "audioinput" )
      call_level_stop( );
}

// NOTE: Peer to peer - the speaker the remote picture plays through; a new microphone or camera opened, sent in the old one's place
// without asking the other again ("replaceTrack( )"), and the old one let go. Muted or off as the old one was.
async function call_devices_direct_switch( kind, id )
{
   var call = g_call;

   if( kind === "audiooutput" )
   {
      await document.getElementById( "call_remote" ).setSinkId( id );

      return;
   }

   var audio = ( kind === "audioinput" );
   var media = await navigator.mediaDevices.getUserMedia( audio ? { audio: Object.assign( { }, c_call_audio, { deviceId: { exact: id } } ) }
    : { video: { deviceId: { exact: id } } } );
   var fresh = audio ? media.getAudioTracks( )[ 0 ] : media.getVideoTracks( )[ 0 ];

   if( ( g_call !== call ) || !call.local )
   {
      fresh.stop( );

      return;
   }

   var old = ( audio ? call.local.getAudioTracks( ) : call.local.getVideoTracks( ) )[ 0 ] || null;
   var sender = call.pc ? call.pc.getSenders( ).filter( function( s ) { return !!s.track && ( s.track.kind === fresh.kind ); } )[ 0 ] : null;

   fresh.enabled = ( old !== null ) ? old.enabled : true;

   try
   {
      if( sender )
         await sender.replaceTrack( fresh );
   }
   catch( e )
   {
      fresh.stop( );

      throw e;
   }

   // NOTE: Ended meanwhile - what was just opened is let go, as nothing else would (found by review, 2026-12-29).
   if( ( g_call !== call ) || !call.local )
   {
      fresh.stop( );

      return;
   }

   if( old !== null )
   {
      call.local.removeTrack( old );
      old.stop( );
   }

   call.local.addTrack( fresh );

   if( !audio )
      document.getElementById( "call_local" ).srcObject = call.local;
}

// NOTE: Those kept for calls asked for once a call is going - a speaker, and through LiveKit a microphone and camera too (peer to peer
// they were asked for as the call began, "call_media( )"). Only those this browser still has.
async function call_devices_restore( )
{
   var saved = call_devices_saved( );
   var kinds = Object.keys( saved ).filter( function( kind ) { return ( kind !== "audiooutput" ) || call_devices_can_choose_speaker( ); } );

   if( kinds.length === 0 )
      return;

   var devices = [ ];

   try
   {
      devices = await navigator.mediaDevices.enumerateDevices( );
   }
   catch( e )
   {
      return;
   }

   var room = call_devices_room( );

   for( var i = 0; i < kinds.length; i++ )
   {
      var kind = kinds[ i ];

      if( ( call_device_there( devices, kind, saved[ kind ] ) === "" ) || ( call_devices_in_use( kind ) === saved[ kind ] ) )
         continue;

      try
      {
         if( room !== null )
            await room.switchActiveDevice( kind, saved[ kind ] );
         else if( ( kind === "audiooutput" ) && ( call_devices_direct( ) !== null ) )
            await document.getElementById( "call_remote" ).setSinkId( saved[ kind ] );
      }
      catch( e )
      {
      }
   }
}

// ---- The microphone's level

function call_level_watch( track )
{
   if( ( g_call_level !== null ) && ( g_call_level.track === track ) )
      return g_call_level;

   call_level_stop( );

   if( !track || ( track.readyState !== "live" ) )
      return null;

   try
   {
      var context = new ( window.AudioContext || window.webkitAudioContext )( );
      var source = context.createMediaStreamSource( new MediaStream( [ track ] ) );
      var analyser = context.createAnalyser( );

      analyser.fftSize = 1024;
      source.connect( analyser );

      g_call_level = { track: track, context: context, source: source, analyser: analyser, data: new Float32Array( analyser.fftSize ), peak: 0,
       heard_at: Date.now( ) };
   }
   catch( e )
   {
      g_call_level = null;
   }

   return g_call_level;
}

// NOTE: The loudest of the last samples - and when anything at all was last heard. Not while muted (a muted microphone gives nothing),
// nor before the browser lets the page's sound run.
function call_level_read( )
{
   var level = g_call_level;

   if( level === null )
      return 0;

   var muted = call_devices_mute_button( ).getAttribute( "aria-pressed" ) === "true";

   if( muted || ( level.context.state !== "running" ) )
   {
      if( level.context.state === "suspended" )
         level.context.resume( ).catch( function( ) { } );

      level.heard_at = Date.now( );
      level.peak = 0;

      return 0;
   }

   level.analyser.getFloatTimeDomainData( level.data );

   var peak = 0;

   for( var i = 0; i < level.data.length; i++ )
      peak = Math.max( peak, Math.abs( level.data[ i ] ) );

   level.peak = peak;

   if( call_level_heard( peak ) )
      level.heard_at = Date.now( );

   return peak;
}

function call_level_silent( )
{
   return ( g_call_level !== null ) && ( ( Date.now( ) - g_call_level.heard_at ) > c_call_silent_ms );
}

function call_level_stop( )
{
   if( g_call_level === null )
      return;

   try
   {
      g_call_level.source.disconnect( );
      g_call_level.context.close( );
   }
   catch( e )
   {
   }

   g_call_level = null;
}

// NOTE: Each second of a call (its time) - the kept devices asked for once it is going, and the arrow by Mute marked while the
// microphone hears nothing at all. Watched all along only where the speaker can be chosen too - not an older Safari, whose phones may
// change how a call sounds for a page reading its microphone; there only while the menu is open.
function call_devices_tick( )
{
   var call = call_devices_call( );

   if( call === null )
      return;

   if( !call.devices_asked && ( call_devices_track( "audio" ) !== null ) )
   {
      call.devices_asked = true;

      call_devices_restore( );
   }

   var open = ( g_call_pop !== null ) && ( g_call_pop.kind === "audio" );

   if( call_devices_can_choose_speaker( ) && !open )
   {
      call_level_watch( call_devices_track( "audio" ) );
      call_level_read( );
   }

   call_devices_mark( );
}

function call_devices_mark( )
{
   var silent = call_level_silent( );

   [ "call_mute_devices", "group_call_mute_devices" ].forEach( function( id )
   {
      var arrow = document.getElementById( id );

      arrow.classList.toggle( "is-warning", silent );
      arrow.setAttribute( "aria-label", silent ? "Microphone and speaker - your microphone isn't hearing anything" : "Microphone and speaker" );
   } );
}

// NOTE: As a call ends - its menu closed, its level let go, and the mark taken away.
function call_devices_forget( )
{
   call_pop_close( null );
   call_level_stop( );
   call_devices_mark( );
}

// ---- The menus

function do_call_devices( button, kind )
{
   if( call_pop_close( button ) )
      return;

   call_pop_open( button, kind );
   call_devices_fill( );

   if( kind === "audio" )
      g_call_pop.timer = window.setInterval( call_devices_meter, c_call_level_ms );
}

// NOTE: The arrow by Accept - the way to answer Preferences doesn't say (2026-12-24, "call_tab.js").
function do_call_how( button )
{
   if( call_pop_close( button ) )
      return;

   call_pop_open( button, "how" ).appendChild( call_pop_item( call_tab_other_text( ), null, null, function( )
   {
      call_pop_close( null );

      do_answer_call( true );
   } ) );

   call_pop_place( );
   call_pop_focus( 0 );
}

function do_call_more( button )
{
   if( call_pop_close( button ) )
      return;

   var panel = button.closest( ".chat-call" );
   var menu = call_pop_open( button, "more" );

   panel.querySelectorAll( ".chat-call-corner .chat-call-btn" ).forEach( function( corner )
   {
      if( corner.hidden )
         return;

      var pressed = corner.getAttribute( "aria-pressed" ) === "true";
      var icon = corner.querySelector( pressed ? ".chat-call-icon.is-pressed" : ".chat-call-icon.is-unpressed" )
       || corner.querySelector( ".chat-call-icon" );

      menu.appendChild( call_pop_item( corner.textContent, icon, null, function( )
      {
         call_pop_close( null );
         corner.click( );
      } ) );
   } );

   var fold = panel.querySelector( ".chat-group-call-tech" );

   if( fold !== null )
   {
      if( menu.children.length > 0 )
         menu.appendChild( call_pop_rule( ) );

      menu.appendChild( call_pop_item( fold.hidden ? "Technical details" : "Hide technical details", null, null, function( )
      {
         call_pop_close( null );

         fold.hidden = !fold.hidden;
         fold.open = !fold.hidden;
      } ) );
   }

   call_pop_place( );
   call_pop_focus( 0 );
}

// NOTE: The device menu drawn afresh - as it opens, as a device is chosen, and as one is plugged in or taken out.
async function call_devices_fill( )
{
   var pop = g_call_pop;
   var devices = [ ];

   try
   {
      devices = await navigator.mediaDevices.enumerateDevices( );
   }
   catch( e )
   {
   }

   if( g_call_pop !== pop )
      return;

   var had_focus = pop.menu.contains( document.activeElement );
   var focused = Array.from( pop.menu.querySelectorAll( ".chat-call-pop-item" ) ).indexOf( document.activeElement );

   pop.menu.replaceChildren( );

   if( pop.kind === "video" )
      call_devices_section( pop.menu, "Camera", "videoinput", devices );
   else if( pop.kind === "speaker" )
      call_devices_section( pop.menu, "Speaker", "audiooutput", devices );
   else
   {
      call_devices_section( pop.menu, "Microphone", "audioinput", devices );

      if( call_devices_can_choose_speaker( ) && devices.some( function( device ) { return device.kind === "audiooutput"; } ) )
      {
         pop.menu.appendChild( call_pop_rule( ) );
         call_devices_section( pop.menu, "Speaker", "audiooutput", devices );
      }
   }

   call_pop_place( );

   call_pop_focus( had_focus ? Math.max( focused, 0 ) : 0 );

   if( pop.kind === "audio" )
      call_devices_meter( );
}

function call_devices_section( menu, heading, kind, devices )
{
   var title = document.createElement( "div" );

   title.className = "chat-call-pop-heading";
   title.textContent = heading;

   menu.appendChild( title );

   // NOTE: From a voice message's player - the call's own if one is going.
   var for_audio = ( g_call_pop.kind === "speaker" ) && ( call_devices_call( ) === null );
   var in_use = for_audio ? call_device_there( devices, kind, call_devices_saved( )[ kind ] ) : call_devices_in_use( kind );
   var rows = call_device_rows( devices, kind, in_use );

   if( rows.length === 0 )
   {
      var none = document.createElement( "div" );

      none.className = "chat-call-pop-said";
      none.textContent = "None found.";

      menu.appendChild( none );
   }

   rows.forEach( function( row )
   {
      var item = call_pop_item( row.label, null, row.chosen, async function( )
      {
         if( row.chosen && ( kind !== "audiooutput" ) )
            return;

         if( for_audio )
            await audio_speaker_choose( row.id );
         else
            await call_devices_choose( kind, row.id );

         if( g_call_pop !== null )
            call_devices_fill( );
      } );

      if( row.is_default )
      {
         var hint = document.createElement( "span" );

         hint.className = "chat-call-pop-hint";
         hint.textContent = "Default";

         item.appendChild( hint );
      }

      menu.appendChild( item );

      // NOTE: The microphone in use with its level under it - and said if it hears nothing.
      if( row.chosen && ( kind === "audioinput" ) )
      {
         var meter = document.createElement( "div" );
         var bars = document.createElement( "span" );
         var said = document.createElement( "div" );

         meter.className = "chat-call-meter";
         bars.className = "chat-call-meter-bars";
         said.className = "chat-call-pop-said chat-call-meter-said";

         for( var i = 0; i < c_call_level_bars; i++ )
            bars.appendChild( document.createElement( "i" ) );

         meter.appendChild( bars );
         menu.appendChild( meter );
         menu.appendChild( said );
      }
   } );
}

function call_devices_meter( )
{
   if( ( g_call_pop === null ) || ( g_call_pop.kind !== "audio" ) )
      return;

   call_level_watch( call_devices_track( "audio" ) );

   var lit = call_level_bars( call_level_read( ) );
   var muted = call_devices_mute_button( ).getAttribute( "aria-pressed" ) === "true";
   var silent = call_level_silent( );

   g_call_pop.menu.querySelectorAll( ".chat-call-meter-bars i" ).forEach( function( bar, i )
   {
      bar.classList.toggle( "is-lit", i < lit );
   } );

   var said = g_call_pop.menu.querySelector( ".chat-call-meter-said" );

   if( said !== null )
   {
      set_text( said, muted ? "You're muted." : ( silent ? "Not hearing anything - try another microphone." : "" ) );

      said.classList.toggle( "is-problem", silent && !muted );
   }

   call_devices_mark( );
}

// ---- A menu over the bar

function call_pop_open( button, kind )
{
   call_pop_close( null );

   var panel = button.closest( ".chat-call" );
   var menu = document.createElement( "div" );

   // NOTE: One not from a call is over the page.
   menu.className = "chat-call-pop" + ( ( panel === null ) ? " is-page" : "" );
   menu.setAttribute( "role", "menu" );
   menu.setAttribute( "aria-label", ( kind === "more" ) ? "More" : button.getAttribute( "aria-label" ) );

   ( panel || document.body ).appendChild( menu );

   button.setAttribute( "aria-expanded", "true" );

   g_call_pop = { menu: menu, button: button, kind: kind, timer: null };

   return menu;
}

// NOTE: Over the button that opened it, kept inside the panel - and no taller than the room above the button.
function call_pop_place( )
{
   if( g_call_pop === null )
      return;

   // NOTE: What it was opened from drawn again, or gone.
   if( !g_call_pop.button.isConnected )
   {
      call_pop_close( null );

      return;
   }

   var menu = g_call_pop.menu;
   var over_page = menu.classList.contains( "is-page" );
   var panel = over_page ? new DOMRect( 0, 0, window.innerWidth, window.innerHeight ) : menu.parentNode.getBoundingClientRect( );
   var button = g_call_pop.button.getBoundingClientRect( );
   var width = menu.offsetWidth;
   var left = Math.max( 8, Math.min( button.left - panel.left, panel.width - width - 8 ) );

   menu.style.left = left + "px";

   // NOTE: Under it, near the top of the page.
   if( over_page && ( ( button.top - 14 ) < menu.scrollHeight ) && ( button.top < ( panel.height / 2 ) ) )
   {
      menu.style.top = ( button.bottom + 6 ) + "px";
      menu.style.bottom = "auto";
      menu.style.maxHeight = Math.max( 120, panel.height - button.bottom - 14 ) + "px";
   }
   else
   {
      menu.style.top = "auto";
      menu.style.bottom = ( panel.bottom - button.top + 6 ) + "px";
      menu.style.maxHeight = Math.max( 120, button.top - panel.top - 14 ) + "px";
   }
}

// NOTE: Closed once a message's player is scrolled out of the conversation.
function call_pop_follow( )
{
   if( g_call_pop === null )
      return;

   var list = g_call_pop.button.closest( "#message_list" );
   var shown = ( list !== null ) ? list.getBoundingClientRect( ) : null;
   var button = g_call_pop.button.getBoundingClientRect( );

   if( ( shown !== null ) && ( ( button.bottom < shown.top ) || ( button.top > shown.bottom ) ) )
      call_pop_close( null );
   else
      call_pop_place( );
}

// NOTE: True if the menu closed was the button's own - its button pressed again.
function call_pop_close( button )
{
   if( g_call_pop === null )
      return false;

   var pop = g_call_pop;

   g_call_pop = null;

   window.clearInterval( pop.timer );

   pop.menu.remove( );
   pop.button.setAttribute( "aria-expanded", "false" );

   return pop.button === button;
}

// NOTE: "chosen" true or false for one of a menu's devices (a choice of one), null for an action.
function call_pop_item( text, icon, chosen, chosen_by )
{
   var item = document.createElement( "button" );
   var tick = document.createElement( "span" );
   var label = document.createElement( "span" );

   item.type = "button";
   item.className = "chat-call-pop-item" + ( chosen ? " is-chosen" : "" );
   item.setAttribute( "role", ( chosen === null ) ? "menuitem" : "menuitemradio" );

   if( chosen !== null )
      item.setAttribute( "aria-checked", chosen ? "true" : "false" );

   tick.className = "chat-call-pop-tick";
   tick.setAttribute( "aria-hidden", "true" );

   if( icon )
      tick.appendChild( icon.cloneNode( true ) );

   // NOTE: Its name in full too - a device's may be cut short.
   label.className = "chat-call-pop-label";
   label.textContent = label.title = text;

   item.appendChild( tick );
   item.appendChild( label );
   item.addEventListener( "click", chosen_by );

   return item;
}

function call_pop_rule( )
{
   var rule = document.createElement( "div" );

   rule.className = "chat-call-pop-rule";
   rule.setAttribute( "role", "separator" );

   return rule;
}

function call_pop_focus( at )
{
   if( g_call_pop === null )
      return;

   var items = Array.from( g_call_pop.menu.querySelectorAll( ".chat-call-pop-item" ) );

   if( items.length > 0 )
      items[ ( at + items.length ) % items.length ].focus( );
}

// NOTE: Escape closes it, back to its button; the arrows go up and down it.
function call_pop_keys( event )
{
   if( g_call_pop === null )
      return;

   if( event.key === "Escape" )
   {
      var button = g_call_pop.button;

      event.stopPropagation( );

      call_pop_close( null );
      button.focus( );

      return;
   }

   if( ( event.key !== "ArrowDown" ) && ( event.key !== "ArrowUp" ) )
      return;

   var items = Array.from( g_call_pop.menu.querySelectorAll( ".chat-call-pop-item" ) );
   var at = items.indexOf( document.activeElement );

   if( at < 0 )
      return;

   event.preventDefault( );

   call_pop_focus( at + ( ( event.key === "ArrowDown" ) ? 1 : -1 ) );
}
