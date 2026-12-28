// Copyright (c) 2026 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Voice messages (2026-12-28) - recorded from the message box's "+", then kept with it as a file chosen is: listened to there, taken off
// again or sent with Send, sealed where files are. And the player for one, or any other audio file, in the conversation. What is only
// working out - the names, the kinds, which is played next - is in "chat_parse.js".

// NOTE: How often the time recorded is drawn, and what else would end a recording looked at (a call).
const c_voice_draw_ms = 200;

// NOTE: Shorter than this is a slip - not kept.
const c_voice_least_seconds = 1;

// NOTE: Moments of nothing, to start the player's one "Audio" within the tap itself - an iPhone lets sound begin only then, and a file is
// fetched first.
const c_audio_silence = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

const c_audio_icons = { play: "M4.5 2.8v10.4l8.6-5.2z", pause: "M4.5 3h2.6v10H4.5zM8.9 3h2.6v10H8.9z" };

// NOTE: The recording being made - { room, state, stream, recorder, pieces, began, before, timer } - or null. "state" is "asking" (for the
// microphone), "recording", "paused" or "ending"; "before" the milliseconds recorded up to the last pause, "began" when it last went on.
var g_voice = null;

// NOTE: A recording not sent, by its room - left there for another, or by a call; back at its message box once the room is.
var g_voice_kept = { };

var g_voice_wake = null;

// NOTE: What is played, one at a time - the "Audio" itself, kept as it may only be started by a tap once ("c_audio_silence"), and
// { key, player, ready, state } with "state" one of "loading", "playing" and "paused".
var g_audio = null;
var g_audio_element = null;

// NOTE: Where each was left, in seconds, and those that could not be played - by key, until sign out.
var g_audio_places = { };
var g_audio_failed = { };

// ---- Recording

function voice_is_recording( )
{
   return ( g_voice !== null );
}

function voice_in_a_call( )
{
   return ( ( g_call !== null ) && ( g_call.state !== "ringing" ) ) || ( g_group_call !== null );
}

function voice_elapsed_ms( )
{
   if( g_voice === null )
      return 0;

   return g_voice.before + ( ( g_voice.state === "recording" ) ? Date.now( ) - g_voice.began : 0 );
}

async function do_voice_start( )
{
   if( g_voice !== null )
      return;

   var refusal = attachment_refusal( );

   if( refusal === null )
      return;

   if( ( refusal === "" ) && ( g_attachment !== null ) )
      refusal = "Send the file with this message first, or remove it - one goes with each.";
   else if( ( refusal === "" ) && voice_in_a_call( ) )
      refusal = "A voice message can't be recorded during a call.";
   else if( ( refusal === "" ) && ( !window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia ) )
      refusal = "This page can't record - the microphone needs the node over HTTPS (or localhost).";

   if( refusal !== "" )
   {
      show_alert( refusal, "is-error" );

      return;
   }

   audio_pause( );

   var voice = { room: g_room, state: "asking", stream: null, recorder: null, pieces: [ ], began: 0, before: 0, timer: null };

   g_voice = voice;

   render_voice( );

   try
   {
      voice.stream = await navigator.mediaDevices.getUserMedia( { audio: call_devices_wanted( "audioinput", c_call_audio ) } );

      // NOTE: Cancelled, or another room opened, while the browser asked.
      if( g_voice !== voice )
      {
         voice_let_go( voice );

         return;
      }

      var options = { audioBitsPerSecond: c_voice_bits_per_second };
      var type = voice_type( function( asked ) { return MediaRecorder.isTypeSupported( asked ); } );

      if( type !== "" )
         options.mimeType = type;

      voice.recorder = new MediaRecorder( voice.stream, options );

      voice.recorder.addEventListener( "dataavailable", function( event )
      {
         if( event.data && ( event.data.size > 0 ) )
            voice.pieces.push( event.data );
      } );

      voice.recorder.addEventListener( "error", function( ) { voice_end( true, "The recording was stopped by the browser." ); } );

      // NOTE: The microphone unplugged, or taken by a phone's own call - what was recorded is kept.
      voice.stream.getAudioTracks( ).forEach( function( track )
      {
         track.addEventListener( "ended", function( )
         {
            if( g_voice === voice )
               voice_end( true, "The recording was stopped - the microphone went away." );
         } );

         track.addEventListener( "mute", function( )
         {
            if( ( g_voice === voice ) && ( voice.state === "recording" ) )
               do_voice_pause( );
         } );
      } );

      voice.recorder.start( );
   }
   catch( e )
   {
      if( g_voice === voice )
         g_voice = null;

      voice_let_go( voice );
      render_voice( );

      var refused = e && ( ( e.name === "NotAllowedError" ) || ( e.name === "SecurityError" ) );
      var missing = e && ( ( e.name === "NotFoundError" ) || ( e.name === "OverconstrainedError" ) );

      show_alert( refused ? "The browser didn't allow the microphone - allow it for this page, then try again."
       : ( missing ? "No microphone was found." : "The microphone couldn't be used - another app may have it." ), "is-error" );

      return;
   }

   voice.state = "recording";
   voice.began = Date.now( );
   voice.timer = window.setInterval( voice_tick, c_voice_draw_ms );

   voice_wake( true );

   render_voice( );

   document.getElementById( "voice_stop" ).focus( );
}

function voice_tick( )
{
   if( g_voice === null )
      return;

   if( voice_elapsed_ms( ) >= c_voice_most_seconds * 1000 )
      voice_end( true, "That's the longest a voice message can be - it's ready to send." );
   else if( voice_in_a_call( ) )
      voice_end( true, "" );
   else
      render_voice( );
}

function do_voice_pause( )
{
   if( ( g_voice === null ) || ( g_voice.recorder === null ) )
      return;

   if( g_voice.state === "recording" )
   {
      g_voice.before = voice_elapsed_ms( );
      g_voice.state = "paused";
      g_voice.recorder.pause( );
   }
   else if( g_voice.state === "paused" )
   {
      g_voice.began = Date.now( );
      g_voice.state = "recording";
      g_voice.recorder.resume( );
   }

   render_voice( );
}

function do_voice_stop( )
{
   voice_end( true, "" );
}

function do_voice_cancel( )
{
   voice_end( false, "" );

   document.getElementById( "composer_input" ).focus( );
}

// NOTE: Stopped - what was recorded kept with the message box ("voice_keep( )") if "keep", and "said", if anything, said.
function voice_end( keep, said )
{
   var voice = g_voice;

   if( ( voice === null ) || ( voice.state === "ending" ) )
      return;

   var seconds = voice_elapsed_ms( ) / 1000;

   window.clearInterval( voice.timer );

   voice_wake( false );

   if( !keep || ( voice.recorder === null ) || ( voice.recorder.state === "inactive" && ( voice.pieces.length === 0 ) ) )
   {
      g_voice = null;

      if( ( voice.recorder !== null ) && ( voice.recorder.state !== "inactive" ) )
         voice.recorder.stop( );

      voice_let_go( voice );
      render_voice( );

      return;
   }

   voice.state = "ending";

   render_voice( );

   var finished = function( )
   {
      // NOTE: Signed out meanwhile.
      if( g_voice !== voice )
         return;

      g_voice = null;

      voice_let_go( voice );
      render_voice( );

      var type = voice.recorder.mimeType || ( ( voice.pieces.length > 0 ) ? voice.pieces[ 0 ].type : "" );

      if( ( seconds < c_voice_least_seconds ) || ( voice.pieces.length === 0 ) )
      {
         if( voice.room === g_room )
            show_alert( "That was too short to keep.", "is-info" );

         return;
      }

      voice_keep( voice.room, new File( voice.pieces, voice_file_name( seconds, type ), { type: type } ), said );
   };

   if( voice.recorder.state === "inactive" )
      finished( );
   else
   {
      voice.recorder.addEventListener( "stop", finished );
      voice.recorder.stop( );
   }
}

function voice_let_go( voice )
{
   if( voice.stream !== null )
      voice.stream.getTracks( ).forEach( function( track ) { track.stop( ); } );
}

// NOTE: A recording to its room's message box, or kept for when that room is open again.
function voice_keep( room, file, said )
{
   file.voice_room = room;

   if( ( room === g_room ) && ( g_attachment === null ) && ( g_edit_unique === "" ) )
   {
      g_attachment = file;

      render_attachment_chip( );

      document.getElementById( "composer_input" ).focus( );
   }
   else
   {
      g_voice_kept[ room ] = file;

      if( said === "" )
         said = "Your voice message is kept in the room you left - it isn't sent.";
   }

   if( said !== "" )
      show_alert( said, "is-info" );
}

// NOTE: Another room opened - before it is ("select_room( )"): a recording being made ends, one not sent stays with its room, and what is
// played pauses, as nothing in the next room could stop it.
function voice_leave_room( room )
{
   if( room === g_room )
      return;

   if( ( g_attachment !== null ) && g_attachment.voice_room )
      g_voice_kept[ g_attachment.voice_room ] = g_attachment;

   audio_pause( );

   voice_end( true, "" );
}

// NOTE: And once it is - its own recording back, if it has one.
function voice_enter_room( )
{
   if( ( g_attachment !== null ) || !g_voice_kept.hasOwnProperty( g_room ) )
      return;

   g_attachment = g_voice_kept[ g_room ];

   delete g_voice_kept[ g_room ];

   render_attachment_chip( );
}

function voice_is_kept( )
{
   return ( g_voice !== null ) || ( Object.keys( g_voice_kept ).length > 0 );
}

// NOTE: The recording in place of the message box's row - the time, and what can be done.
function render_voice( )
{
   var on = ( g_voice !== null );
   var composer = document.getElementById( "composer" );

   composer.classList.toggle( "is-voice", on );

   document.getElementById( "composer_voice" ).hidden = !on;

   if( !on )
      return;

   var asking = ( g_voice.state === "asking" );
   var paused = ( g_voice.state === "paused" );
   var ending = ( g_voice.state === "ending" );
   var pause = document.getElementById( "voice_pause" );

   document.getElementById( "composer_voice" ).dataset.state = g_voice.state;
   document.getElementById( "voice_state" ).textContent = asking ? "Allow the microphone…"
    : ( paused ? "Paused" : ( ending ? "Finishing…" : "Recording" ) );

   document.getElementById( "voice_time" ).textContent = asking ? "" : clock_text( voice_elapsed_ms( ) / 1000 );
   document.getElementById( "voice_most" ).textContent = asking ? "" : " / " + clock_text( c_voice_most_seconds );

   pause.disabled = asking || ending;
   pause.textContent = paused ? "Resume" : "Pause";

   document.getElementById( "voice_stop" ).disabled = asking || ending;
}

// NOTE: The screen kept on while recording - a phone that locks lets the microphone go. As a call's is ("call_wake( )").
async function voice_wake( on )
{
   if( g_voice_wake !== null )
   {
      g_voice_wake.release( ).catch( function( ) { } );

      g_voice_wake = null;
   }

   if( !on || !navigator.wakeLock )
      return;

   try
   {
      var lock = await navigator.wakeLock.request( "screen" );

      if( g_voice === null )
         lock.release( ).catch( function( ) { } );
      else
         g_voice_wake = lock;
   }
   catch( e )
   {
      g_voice_wake = null;
   }
}

// NOTE: At sign out - the recording, those kept, and what is played, all let go.
function voice_forget( )
{
   voice_end( false, "" );

   // NOTE: One that was finishing is dropped too.
   if( g_voice !== null )
   {
      voice_let_go( g_voice );

      g_voice = null;
   }

   audio_pause( );

   g_audio = null;
   g_audio_places = { };
   g_audio_failed = { };
   g_voice_kept = { };

   render_voice( );
}

// ---- Playing

function voice_rate( )
{
   try
   {
      return parse_voice_rate( localStorage.getItem( c_storage_voice_rate ) );
   }
   catch( e )
   {
      return 1;
   }
}

function voice_played_key( )
{
   return account_storage_key( c_storage_voice_played_by_name, ciyam.username, ciyam.is_admin );
}

function voice_played( )
{
   try
   {
      return parse_voice_played( localStorage.getItem( voice_played_key( ) ) );
   }
   catch( e )
   {
      return [ ];
   }
}

function audio_button( class_name, label )
{
   var button = document.createElement( "button" );

   button.type = "button";
   button.className = class_name;
   button.setAttribute( "aria-label", label );
   button.title = label;

   return button;
}

function audio_icon( path )
{
   var svg = document.createElementNS( "http://www.w3.org/2000/svg", "svg" );
   var shape = document.createElementNS( "http://www.w3.org/2000/svg", "path" );

   svg.setAttribute( "viewBox", "0 0 16 16" );
   svg.setAttribute( "width", "16" );
   svg.setAttribute( "height", "16" );
   svg.setAttribute( "aria-hidden", "true" );
   svg.setAttribute( "focusable", "false" );

   shape.setAttribute( "d", path );
   shape.setAttribute( "fill", "currentColor" );

   svg.appendChild( shape );

   return svg;
}

// NOTE: A player - play and pause, a bar to move through it, the time and the speed. "about" is { key, name, mine, fetch, removed }: "fetch"
// resolving its "Blob", or null if it has gone ("removed( )" then drawing that). Nothing is fetched until it is played.
function audio_player( about )
{
   var seconds = voice_seconds( about.name );
   var player = document.createElement( "span" );
   var bar = document.createElement( "input" );
   var time = document.createElement( "span" );
   var play = audio_button( "chat-audio-play", "" );
   var rate = audio_button( "chat-audio-rate", "" );

   player.className = "chat-audio" + ( ( seconds >= 0 ) ? " is-voice" : "" );
   player.dataset.audio = about.key;
   player.dataset.mine = about.mine ? "1" : "";
   player.audio_about = about;
   player.audio_seconds = seconds;

   bar.type = "range";
   bar.className = "chat-audio-bar";
   bar.min = "0";
   bar.step = "0.1";
   bar.setAttribute( "aria-label", "Move through it" );

   time.className = "chat-audio-time";

   player.append( play, bar, time, rate );

   play.addEventListener( "click", function( ) { audio_toggle( player ); } );

   bar.addEventListener( "input", function( ) { audio_move( player, Number( bar.value ) ); } );

   rate.addEventListener( "click", do_voice_rate );

   render_audio( player );

   return player;
}

function render_audio( player )
{
   var about = player.audio_about;
   var is_this = ( g_audio !== null ) && ( g_audio.key === about.key );
   var playing = is_this && ( g_audio.state !== "paused" );
   var place = g_audio_places[ about.key ] || 0;
   var length = Math.max( player.audio_seconds, 0 );
   var play = player.querySelector( ".chat-audio-play" );
   var bar = player.querySelector( ".chat-audio-bar" );
   var time = player.querySelector( ".chat-audio-time" );
   var rate = player.querySelector( ".chat-audio-rate" );
   var what = ( player.audio_seconds >= 0 ) ? "voice message" : about.name;
   var failed = g_audio_failed.hasOwnProperty( about.key );

   if( is_this && g_audio.ready && isFinite( g_audio_element.duration ) && ( g_audio_element.duration > 0 ) )
      player.audio_seconds_known = g_audio_element.duration;

   if( player.audio_seconds_known )
      length = player.audio_seconds_known;

   if( ( play.dataset.shows || "" ) !== ( playing ? "pause" : "play" ) )
   {
      play.dataset.shows = playing ? "pause" : "play";
      play.replaceChildren( audio_icon( playing ? c_audio_icons.pause : c_audio_icons.play ) );
   }

   play.title = ( playing ? "Pause " : "Play " ) + what;
   play.setAttribute( "aria-label", play.title + ( ( length > 0 ) ? ", " + clock_text( length ) : "" ) );
   play.disabled = failed;

   bar.max = String( Math.max( length, place, 0.1 ) );
   bar.value = String( place );
   bar.disabled = failed || ( length === 0 );
   bar.style.setProperty( "--chat-audio-at", ( 100 * place / Number( bar.max ) ) + "%" );
   bar.setAttribute( "aria-valuetext", clock_text( place ) + " of " + clock_text( length ) );

   if( failed )
      time.textContent = "Can't be played here - save it instead";
   else if( is_this || ( place > 0 ) )
      time.textContent = clock_text( place ) + ( ( length > 0 ) ? " / " + clock_text( length ) : "" );
   else
      time.textContent = ( length > 0 ) ? clock_text( length ) : "";

   rate.textContent = voice_rate( ) + "×";
   rate.title = "Speed - " + voice_rate( ) + " times";
   rate.setAttribute( "aria-label", rate.title );
   rate.hidden = failed;

   player.classList.toggle( "is-loading", is_this && ( g_audio.state === "loading" ) );
   player.classList.toggle( "is-unplayed", ( player.audio_seconds >= 0 ) && !about.mine && ( voice_played( ).indexOf( about.key ) < 0 ) );
}

// NOTE: Each player of that key - the same message may be drawn more than once, or again as the room is read. All of them with none.
function render_audios( key )
{
   document.querySelectorAll( ".chat-audio" ).forEach( function( player )
   {
      if( ( key === undefined ) || ( player.dataset.audio === key ) )
         render_audio( player );
   } );
}

function audio_is_drawn( key )
{
   return Array.prototype.some.call( document.querySelectorAll( ".chat-audio" ), function( player ) { return player.dataset.audio === key; } );
}

function audio_prepare( )
{
   if( g_audio_element !== null )
      return;

   g_audio_element = new Audio( );

   g_audio_element.addEventListener( "timeupdate", function( )
   {
      if( ( g_audio === null ) || !g_audio.ready )
         return;

      g_audio_places[ g_audio.key ] = g_audio_element.currentTime;

      var key = g_audio.key;

      // NOTE: Or its message gone from the page - expired, or deleted.
      if( voice_in_a_call( ) || !audio_is_drawn( key ) )
         audio_pause( );

      render_audios( key );
   } );

   g_audio_element.addEventListener( "durationchange", function( ) { if( ( g_audio !== null ) && g_audio.ready ) render_audios( g_audio.key ); } );

   // NOTE: Paused by the system - a phone's own call, or headphones pulled out.
   g_audio_element.addEventListener( "pause", function( )
   {
      if( ( g_audio !== null ) && g_audio.ready && ( g_audio.state === "playing" ) && !g_audio_element.ended )
      {
         g_audio.state = "paused";

         render_audios( g_audio.key );
      }
   } );

   g_audio_element.addEventListener( "ended", function( )
   {
      if( ( g_audio === null ) || !g_audio.ready )
         return;

      var was = g_audio;

      g_audio = null;

      delete g_audio_places[ was.key ];

      render_audios( was.key );

      audio_play_next( was );
   } );

   // NOTE: Started within the tap - see "c_audio_silence".
   g_audio_element.src = c_audio_silence;

   var started = g_audio_element.play( );

   if( started )
      started.catch( function( ) { } );
}

function audio_pause( )
{
   if( ( g_audio === null ) || ( g_audio.state === "paused" ) )
      return;

   var key = g_audio.key;

   // NOTE: One still being fetched is given up instead.
   if( g_audio.ready )
      g_audio.state = "paused";
   else
      g_audio = null;

   g_audio_element.pause( );

   render_audios( key );
}

function audio_toggle( player )
{
   var key = player.audio_about.key;

   if( ( g_audio !== null ) && ( g_audio.key === key ) && ( g_audio.state !== "paused" ) )
      audio_pause( );
   else if( g_voice !== null )
      show_alert( "Finish the recording first.", "is-info" );
   else if( voice_in_a_call( ) )
      show_alert( "Voice messages can be played once the call is over.", "is-info" );
   else
      audio_play( player );
}

async function audio_play( player )
{
   var about = player.audio_about;

   audio_prepare( );
   audio_pause( );

   var now = { key: about.key, player: player, ready: false, state: "loading" };
   var last = ( g_audio !== null ) ? g_audio.key : "";

   g_audio = now;

   if( last !== "" )
      render_audios( last );

   render_audios( about.key );

   var blob = await about.fetch( );

   if( g_audio !== now )
      return;

   if( blob === null )
   {
      g_audio = null;

      about.removed( );

      return;
   }

   try
   {
      var url = attachment_url( blob );
      var place = g_audio_places[ about.key ] || 0;

      if( g_audio_element.src !== url )
         g_audio_element.src = url;

      g_audio_element.defaultPlaybackRate = voice_rate( );
      g_audio_element.playbackRate = voice_rate( );

      if( Math.abs( g_audio_element.currentTime - place ) > 0.3 )
         g_audio_element.currentTime = place;

      await g_audio_element.play( );

      if( g_audio !== now )
         return;

      now.ready = true;
      now.state = "playing";

      if( !about.composer )
         voice_mark_played( about.key );
   }
   catch( e )
   {
      if( g_audio !== now )
         return;

      g_audio = null;

      // NOTE: Not allowed to start without a tap - it may be with the next. Anything else is of a kind this browser can't play.
      if( e && ( e.name !== "NotAllowedError" ) && ( e.name !== "AbortError" ) )
         g_audio_failed[ about.key ] = true;
   }

   render_audios( about.key );
}

function audio_move( player, seconds )
{
   var key = player.audio_about.key;

   g_audio_places[ key ] = seconds;

   if( ( g_audio !== null ) && ( g_audio.key === key ) && g_audio.ready )
      g_audio_element.currentTime = seconds;

   render_audios( key );
}

function do_voice_rate( )
{
   var rate = next_voice_rate( voice_rate( ) );

   try
   {
      localStorage.setItem( c_storage_voice_rate, String( rate ) );
   }
   catch( e )
   {
   }

   if( g_audio_element !== null )
   {
      g_audio_element.defaultPlaybackRate = rate;
      g_audio_element.playbackRate = rate;
   }

   render_audios( );
}

function voice_mark_played( key )
{
   try
   {
      localStorage.setItem( voice_played_key( ), JSON.stringify( with_voice_played( voice_played( ), key ) ) );
   }
   catch( e )
   {
   }
}

// NOTE: One played to its end - the next below it not yet played follows by itself, voice messages alone.
function audio_play_next( was )
{
   if( ( was.player.audio_seconds < 0 ) || was.player.audio_about.composer || ( g_voice !== null ) || voice_in_a_call( ) )
      return;

   var players = Array.prototype.slice.call( document.querySelectorAll( "#message_list .chat-audio.is-voice" ) );

   var key = next_voice( players.map( function( player ) { return { key: player.dataset.audio, mine: ( player.dataset.mine === "1" ) }; } ),
    was.key, voice_played( ) );

   var next = players.filter( function( player ) { return player.dataset.audio === key; } );

   if( ( key !== "" ) && ( next.length > 0 ) )
      audio_play( next[ next.length - 1 ] );
}

// ---- Where they are drawn

// NOTE: An audio file in a message ("draw_attachment( )") - the player, with its name to save it by unless it is a voice message, which has
// a Save of its own. "save" and "removed" are what "draw_attachment( )" does for any file.
function draw_audio_attachment( box, sender, attachment, secrets, save_button, removed )
{
   var player = audio_player( { key: sender + "/" + attachment.stored, name: attachment.name, mine: ( sender === ciyam.username ), removed: removed,
    fetch: function( ) { return fetch_attachment( sender, attachment, secrets ); } } );

   box.classList.add( "is-audio" );

   if( voice_seconds( attachment.name ) >= 0 )
   {
      save_button.className = "chat-audio-save";
      save_button.title = "Save voice message";
      save_button.setAttribute( "aria-label", save_button.title );
      save_button.replaceChildren( audio_icon( "M7.2 2h1.6v6.2l2.3-2.3 1.1 1.1L8 11.2 3.8 7l1.1-1.1 2.3 2.3zM3 12.4h10V14H3z" ) );

      player.appendChild( save_button );
      box.replaceChildren( player );
   }
   else
      box.replaceChildren( save_button, player );
}

// NOTE: And with the message box, before it is sent - the file itself played.
function draw_composer_audio( )
{
   var holder = document.getElementById( "composer_attachment_audio" );
   var file = ( ( g_attachment !== null ) && ( audio_type( g_attachment.name ) !== "" ) ) ? g_attachment : null;

   if( holder.audio_file === file )
      return;

   // NOTE: The last one sent or taken off - no longer played, nor its address kept.
   if( holder.audio_file )
   {
      if( ( g_audio !== null ) && ( g_audio.player.dataset.composer === "1" ) )
      {
         audio_pause( );

         g_audio = null;
      }

      if( holder.audio_file.chat_url && ( g_voice_kept[ holder.audio_file.voice_room ] !== holder.audio_file ) )
      {
         URL.revokeObjectURL( holder.audio_file.chat_url );

         delete holder.audio_file.chat_url;
      }
   }

   holder.audio_file = file;
   holder.hidden = ( file === null );
   holder.replaceChildren( );

   if( file === null )
      return;

   var key = "composer/" + file.lastModified + "/" + file.size;

   delete g_audio_places[ key ];

   var player = audio_player( { key: key, name: file.name, mine: true, composer: true, removed: function( ) { },
    fetch: function( ) { return Promise.resolve( file ); } } );

   player.dataset.composer = "1";

   holder.appendChild( player );
}
