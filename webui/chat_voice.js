// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Voice messages (2026-12-28) - recorded from the message box, then kept with it as a file chosen is: listened to there, taken off
// again or sent with Send, sealed where files are. And the player for one, or any other audio file, in the conversation. What is only
// working out - the names, the kinds, which is played next - is in "chat_parse.js".

// NOTE: How often the time recorded is drawn, and what else would end a recording looked at (a call).
const c_voice_draw_ms = 200;

// NOTE: Before it records (2026-12-29) - a moment to get ready, then a beep, over before the recording begins so as not to be in it. Then said to
// see as well, for this long, for where a beep can't be heard.
const c_voice_ready_ms = 500;
const c_voice_beep_ms = 160;
const c_voice_beep_gap_ms = 120;
const c_voice_speak_ms = 1500;

// NOTE: Recorded for this much longer once stopped (2026-12-30) - the sound reaches the page late, by a second on a slow machine, so the last
// words said were lost.
const c_voice_tail_ms = 1000;

// NOTE: Shorter than this is a slip - not kept.
const c_voice_least_seconds = 1;

const c_audio_icons = { play: "M4.5 2.8v10.4l8.6-5.2z", pause: "M4.5 3h2.6v10H4.5zM8.9 3h2.6v10H8.9z",
 speaker: "M2.2 6v4h2.6l3.4 2.9V3.1L4.8 6zM10.2 5.1v1.4a1.8 1.8 0 0 1 0 3v1.4a3.1 3.1 0 0 0 0-5.8z"
 + "M10.2 2.6v1.3a4.3 4.3 0 0 1 0 8.2v1.3a5.6 5.6 0 0 0 0-10.8z" };

// NOTE: The recording being made - { room, state, stream, recorder, pieces, first, began, before, timer, stopping, seconds, said } - or null.
// "state" is "asking" (for the microphone), "ready" (about to beep), "recording", "paused" or "ending"; "first" when it began, "before" the
// milliseconds recorded up to the last pause, "began" when it last went on; "stopping" once Stop is pressed, for what is still to come;
// "seconds" and "said", once ending, its length and why it ended.
var g_voice = null;

// NOTE: A recording not sent, by its room - left there for another, or by a call; back at its message box once the room is.
var g_voice_kept = { };

var g_voice_wake = null;

// NOTE: What is played, one at a time - the "Audio" itself, kept as it may only be started by a tap once ("audio_silence( )"), and
// { key, player, ready, state } with "state" one of "loading", "playing" and "paused".
var g_audio = null;
var g_audio_element = null;

// NOTE: The speaker chosen and not there, already said so.
var g_audio_speaker_told = "";

// NOTE: Where each was left, in seconds, and those that could not be played - by key, until sign out.
var g_audio_places = { };
var g_audio_failed = { };

// ---- Recording

function voice_is_recording( )
{
   return ( g_voice !== null );
}

function voice_possible( )
{
   return !!window.MediaRecorder && !!navigator.mediaDevices && !!navigator.mediaDevices.getUserMedia;
}

// NOTE: A call here, or in a tab of its own.
function voice_in_a_call( )
{
   return ( ( g_call !== null ) && ( g_call.state !== "ringing" ) ) || ( g_group_call !== null ) || ( call_elsewhere( ) !== null );
}

function voice_elapsed_ms( )
{
   if( g_voice === null )
      return 0;

   return g_voice.before + ( ( g_voice.state === "recording" ) ? Date.now( ) - g_voice.began : 0 );
}

// NOTE: One short beep, as loud as a ring - none where the page can't make sound, which is what "Speak now" is for.
function voice_beep( )
{
   var context = call_audio( );

   if( ( context === null ) || ( context.state !== "running" ) )
      return;

   call_tone( context, context.destination, [ 880 ], context.currentTime, c_voice_beep_ms / 1000, 0.5, false );
}

// NOTE: Ready, then the beep - true if it is still wanted once that is over.
async function voice_get_ready( voice )
{
   voice.state = "ready";

   render_voice( );

   await new Promise( function( resolve ) { window.setTimeout( resolve, c_voice_ready_ms ); } );

   if( g_voice === voice )
   {
      voice_beep( );

      await new Promise( function( resolve ) { window.setTimeout( resolve, c_voice_beep_ms + c_voice_beep_gap_ms ); } );
   }

   return ( g_voice === voice );
}

async function do_voice_start( )
{
   if( g_voice !== null )
      return;

   var refusal = attachment_refusal( "A voice message" );

   if( refusal === null )
      return;

   if( ( refusal === "" ) && ( g_attachment !== null ) )
      refusal = "Send the file with this message first, or remove it - one goes with each.";
   else if( ( refusal === "" ) && voice_in_a_call( ) )
      refusal = "A voice message can't be recorded during a call.";
   else if( ( refusal === "" ) && !voice_possible( ) )
      refusal = "This page can't record - the microphone needs the node over HTTPS (or localhost).";

   if( refusal !== "" )
   {
      show_alert( refusal, "is-error" );

      return;
   }

   audio_pause( );

   var voice = { room: g_room, state: "asking", stream: null, recorder: null, pieces: [ ], first: 0, began: 0, before: 0, timer: null,
    stopping: false, seconds: 0, said: "" };

   g_voice = voice;

   render_voice( );

   document.getElementById( "voice_cancel" ).focus( );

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

      voice.recorder.addEventListener( "stop", function( ) { voice_finished( voice ); } );

      voice.recorder.addEventListener( "error", function( )
      {
         if( g_voice === voice )
            voice_end( true, "The recording was stopped by the browser." );
      } );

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

      // NOTE: Cancelled, or anything else that ends one, while it was about to begin - the microphone is let go of by that.
      if( !await voice_get_ready( voice ) )
         return;

      voice.recorder.start( );
   }
   catch( e )
   {
      voice_let_go( voice );

      // NOTE: Cancelled meanwhile - nothing to say.
      if( g_voice !== voice )
         return;

      g_voice = null;

      render_voice( );

      var refused = e && ( ( e.name === "NotAllowedError" ) || ( e.name === "SecurityError" ) );
      var missing = e && ( ( e.name === "NotFoundError" ) || ( e.name === "OverconstrainedError" ) );

      show_alert( refused ? "The browser didn't allow the microphone - allow it for this page, then try again."
       : ( missing ? "No microphone was found." : "The microphone couldn't be used - another app may have it." ), "is-error" );

      document.getElementById( "composer_input" ).focus( );

      return;
   }

   voice.state = "recording";
   voice.began = Date.now( );
   voice.first = voice.began;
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
   var voice = g_voice;

   if( ( voice === null ) || voice.stopping )
      return;

   // NOTE: Paused, there is no more to come - nor from a slip, which is not to be made long enough to keep.
   if( ( voice.state !== "recording" ) || ( voice_elapsed_ms( ) < c_voice_least_seconds * 1000 ) )
   {
      voice_end( true, "" );

      return;
   }

   voice.stopping = true;

   render_voice( );

   window.setTimeout( function( )
   {
      if( g_voice === voice )
         voice_end( true, "" );
   }, c_voice_tail_ms );
}

function do_voice_cancel( )
{
   voice_end( false, "" );

   document.getElementById( "composer_input" ).focus( );
}

// NOTE: Stopped - what was recorded kept with the message box if "keep", and "said", if anything, said. The recorder gives the last of it
// before its "stop", so the keeping waits for that ("voice_finished( )"). Dropped, even while that is waited for, without.
function voice_end( keep, said )
{
   var voice = g_voice;

   if( ( voice === null ) || ( keep && ( voice.state === "ending" ) ) )
      return;

   // NOTE: Nothing to keep before it has begun.
   var begun = ( voice.recorder !== null ) && ( voice.state !== "ready" );
   var going = ( voice.recorder !== null ) && ( voice.recorder.state !== "inactive" );

   voice_note_end( voice, said );

   if( !keep || !begun )
   {
      g_voice = null;

      voice_let_go( voice );
   }

   render_voice( );

   if( keep && !begun && ( said !== "" ) )
      show_alert( said, "is-error" );

   if( going )
      voice.recorder.stop( );
}

function voice_note_end( voice, said )
{
   voice.seconds = voice_elapsed_ms( ) / 1000;
   voice.said = said;
   voice.state = "ending";

   window.clearInterval( voice.timer );

   voice_wake( false );
}

// NOTE: The recorder has stopped - asked to, or by itself, as when the microphone is unplugged.
function voice_finished( voice )
{
   // NOTE: Dropped, or signed out, meanwhile.
   if( g_voice !== voice )
      return;

   if( voice.state !== "ending" )
      voice_note_end( voice, "The recording was stopped - the microphone went away." );

   g_voice = null;

   voice_let_go( voice );
   render_voice( );

   var type = voice.recorder.mimeType || ( ( voice.pieces.length > 0 ) ? voice.pieces[ 0 ].type : "" );

   if( ( voice.seconds >= c_voice_least_seconds ) && ( voice.pieces.length > 0 ) )
      voice_keep( voice.room, new File( voice.pieces, voice_file_name( voice.seconds, type, new Date( voice.first ) ), { type: type } ), voice.said );
   else if( voice.room === g_room )
   {
      if( voice.seconds < c_voice_least_seconds )
         show_alert( "That was too short to keep.", "is-info" );
      else
         show_alert( "The recording couldn't be kept - try again.", "is-error" );

      document.getElementById( "composer_input" ).focus( );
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

// NOTE: Another room opened, or none ("" - the list of them on a phone, or an invitation) - before it is: a recording being made ends, one
// not sent stays with its room, and what is played pauses, as nothing in the next room could stop it.
function voice_leave_room( room )
{
   if( room === g_room )
      return;

   audio_pause( );

   if( ( g_attachment !== null ) && g_attachment.voice_room )
   {
      g_voice_kept[ g_attachment.voice_room ] = g_attachment;
      g_attachment = null;

      render_attachment_chip( );
   }

   voice_end( true, "" );
}

// NOTE: This user no longer in the room - nowhere to send its recording.
function voice_drop_room( room )
{
   if( ( g_voice !== null ) && ( g_voice.room === room ) )
      voice_end( false, "" );

   if( ( g_attachment !== null ) && ( g_attachment.voice_room === room ) )
   {
      g_attachment = null;

      render_attachment_chip( );
   }

   if( g_voice_kept.hasOwnProperty( room ) )
      voice_sent( g_voice_kept[ room ] );

   if( g_room === room )
      audio_pause( );
}

// NOTE: One sent, though its room was left as it went - no longer kept to send.
function voice_sent( file )
{
   if( g_voice_kept[ file.voice_room ] !== file )
      return;

   delete g_voice_kept[ file.voice_room ];

   audio_forget_url( file );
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
   var ready = ( g_voice.state === "ready" );
   var speak = ( g_voice.state === "recording" ) && !g_voice.stopping && ( ( Date.now( ) - g_voice.first ) < c_voice_speak_ms );
   var paused = ( g_voice.state === "paused" );
   var ended = ( g_voice.state === "ending" );
   var ending = ended || g_voice.stopping;
   var pause = document.getElementById( "voice_pause" );
   var seconds = ended ? g_voice.seconds : ( voice_elapsed_ms( ) / 1000 );

   document.getElementById( "composer_voice" ).dataset.state = g_voice.state;
   document.getElementById( "composer_voice" ).classList.toggle( "is-speak", speak );

   // NOTE: Written only as each changes - drawn several times a second, a screen reader would say it each time.
   set_text( document.getElementById( "voice_state" ), asking ? "Allow the microphone…" : ( ready ? "Get ready…"
    : ( paused ? "Paused" : ( ending ? "Finishing…" : ( speak ? "Speak now" : "Recording" ) ) ) ) );
   set_text( document.getElementById( "voice_time" ), ( asking || ready ) ? "" : clock_text( seconds ) );
   set_text( document.getElementById( "voice_most" ), ( asking || ready ) ? "" : " / " + clock_text( c_voice_most_seconds ) );
   set_text( document.getElementById( "voice_cancel" ), ( asking || ready ) ? "Cancel" : "Delete" );
   set_text( pause, paused ? "Resume" : "Pause" );

   pause.disabled = asking || ready || ending;

   document.getElementById( "voice_stop" ).disabled = asking || ready || ending;
}

// NOTE: The screen kept on while recording - a phone that locks lets the microphone go. As a call's is ("call_wake( )"), and asked again as
// the page shows, below.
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

      if( ( g_voice === null ) || ( g_voice.state === "ending" ) )
         lock.release( ).catch( function( ) { } );
      else
         g_voice_wake = lock;
   }
   catch( e )
   {
      g_voice_wake = null;
   }
}

document.addEventListener( "visibilitychange", function( )
{
   if( ( document.visibilityState === "visible" ) && ( g_voice !== null ) && [ "recording", "paused" ].includes( g_voice.state ) )
      voice_wake( true );
} );

// NOTE: At sign out - the recording, those kept, and what is played, all let go.
function voice_forget( )
{
   voice_end( false, "" );

   audio_pause( );
   call_pop_close( null );

   Object.keys( g_voice_kept ).forEach( function( room ) { audio_forget_url( g_voice_kept[ room ] ); } );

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
   bar.setAttribute( "aria-label", "Position" );

   time.className = "chat-audio-time";

   player.append( play, bar, time, rate );

   if( audio_speaker_offered( ) )
   {
      var speaker = audio_button( "chat-audio-speaker", "Choose the speaker" );

      speaker.setAttribute( "aria-haspopup", "menu" );
      speaker.setAttribute( "aria-expanded", "false" );
      speaker.appendChild( audio_icon( c_audio_icons.speaker ) );
      speaker.addEventListener( "click", function( ) { do_audio_speaker( speaker ); } );

      player.appendChild( speaker );
   }

   play.addEventListener( "click", function( ) { audio_toggle( player ); } );

   bar.addEventListener( "input", function( ) { audio_move( player, Number( bar.value ) ); } );

   bar.addEventListener( "keydown", function( event )
   {
      var way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[ event.key ];

      if( way === undefined )
         return;

      event.preventDefault( );

      audio_move( player, audio_step( Number( bar.value ), Number( bar.max ), way ) );
   } );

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
   var unplayed = ( player.audio_seconds >= 0 ) && !about.mine && ( voice_played( ).indexOf( about.key ) < 0 );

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
   play.setAttribute( "aria-label", play.title + ( ( length > 0 ) ? ", " + clock_text( length ) : "" ) + ( unplayed ? ", not played yet" : "" ) );
   play.disabled = failed;

   bar.max = String( Math.max( length, place, 0.1 ) );
   bar.value = String( place );
   bar.disabled = failed || ( length === 0 );
   bar.style.setProperty( "--chat-audio-at", ( 100 * place / Number( bar.max ) ) + "%" );
   bar.setAttribute( "aria-valuetext", clock_text( place ) + " of " + clock_text( length ) );

   if( failed )
      time.textContent = "Can't be played here" + ( about.composer ? "" : " - save it instead" );
   else if( is_this || ( place > 0 ) )
      time.textContent = clock_text( place ) + ( ( length > 0 ) ? " / " + clock_text( length ) : "" );
   else
      time.textContent = ( length > 0 ) ? clock_text( length ) : "";

   rate.textContent = voice_rate( ) + "×";
   rate.title = "Speed - " + voice_rate( ) + " times";
   rate.setAttribute( "aria-label", rate.title );
   rate.hidden = failed;

   var speaker = player.querySelector( ".chat-audio-speaker" );

   if( speaker !== null )
      speaker.hidden = failed;

   player.classList.toggle( "is-loading", is_this && ( g_audio.state === "loading" ) );
   player.classList.toggle( "is-unplayed", unplayed );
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

// NOTE: A tenth of a second of nothing, to start the player's one "Audio" within the tap itself - an iPhone lets sound begin only then, and
// a file is fetched first.
function audio_silence( )
{
   var rate = 8000;
   var samples = rate / 10;
   var bytes = new Uint8Array( 44 + samples ).fill( 128, 44 );
   var view = new DataView( bytes.buffer );

   bytes.set( new TextEncoder( ).encode( "RIFF" ), 0 );
   bytes.set( new TextEncoder( ).encode( "WAVEfmt " ), 8 );
   bytes.set( new TextEncoder( ).encode( "data" ), 36 );

   view.setUint32( 4, 36 + samples, true );
   view.setUint32( 16, 16, true );
   view.setUint16( 20, 1, true );
   view.setUint16( 22, 1, true );
   view.setUint32( 24, rate, true );
   view.setUint32( 28, rate, true );
   view.setUint16( 32, 1, true );
   view.setUint16( 34, 8, true );
   view.setUint32( 40, samples, true );

   return new Blob( [ bytes ], { type: "audio/wav" } );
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

   g_audio_element.src = URL.createObjectURL( audio_silence( ) );

   var started = g_audio_element.play( );

   if( started )
      started.catch( function( ) { } );
}

// ---- The speaker (2026-12-28: a voice message played through the wrong one, with no way to change it) - the one chosen for calls in this
// browser, and chosen here for them too ("chat_call_devices.js").

// NOTE: Not on a phone, which moves its sound itself.
function audio_speaker_offered( )
{
   return !notify_is_mobile( ) && !!navigator.mediaDevices && call_devices_can_choose_speaker( );
}

// NOTE: A browser names its speakers only to a page that may use the microphone - asked for here, and let go at once.
async function do_audio_speaker( button )
{
   if( call_pop_close( button ) )
      return;

   try
   {
      var devices = await navigator.mediaDevices.enumerateDevices( );

      if( !devices.some( function( device ) { return ( device.kind === "audiooutput" ) && ( device.label !== "" ); } ) )
         ( await navigator.mediaDevices.getUserMedia( { audio: true } ) ).getTracks( ).forEach( function( track ) { track.stop( ); } );
   }
   catch( e )
   {
      var refused = e && ( ( e.name === "NotAllowedError" ) || ( e.name === "SecurityError" ) );

      show_alert( refused ? "Allow the microphone to choose a speaker - the browser lists them only then."
       : "The browser didn't list the speakers - it needs a microphone it can use for that.", "is-info" );

      return;
   }

   if( !button.isConnected )
      return;

   call_pop_open( button, "speaker" );
   call_devices_fill( );
}

async function audio_speaker_choose( id )
{
   var was = ( g_audio_element !== null ) ? ( g_audio_element.sinkId || "" ) : "";

   g_audio_speaker_told = "";

   try
   {
      // NOTE: Let go first, as a call's is ("call_devices_speaker_let_go( )").
      if( g_audio_element !== null )
      {
         await g_audio_element.setSinkId( "" );
         await g_audio_element.setSinkId( id );
      }

      call_devices_save( "audiooutput", id );
   }
   catch( e )
   {
      if( g_audio_element !== null )
         g_audio_element.setSinkId( was ).catch( function( ) { } );

      show_alert( c_call_devices_failed.audiooutput, "is-info" );
   }
}

// NOTE: Before each is played - the one chosen, or the system's own if it can't be used, which is said once. A browser that doesn't name
// its speakers just now may still take the one it did before.
async function audio_speaker_use( )
{
   var id = call_devices_saved( ).audiooutput || "";

   if( !audio_speaker_offered( ) || ( ( id === "" ) && !g_audio_element.sinkId ) )
      return;

   try
   {
      var devices = await navigator.mediaDevices.enumerateDevices( );
      var named = devices.some( function( device ) { return ( device.kind === "audiooutput" ) && ( device.deviceId !== "" ); } );
      var use = named ? call_device_there( devices, "audiooutput", id ) : id;

      if( g_audio_element.sinkId !== use )
         await g_audio_element.setSinkId( use );
   }
   catch( e )
   {
      await g_audio_element.setSinkId( "" ).catch( function( ) { } );
   }

   if( ( id !== "" ) && ( g_audio_element.sinkId !== id ) && ( g_audio_speaker_told !== id ) )
   {
      g_audio_speaker_told = id;

      show_alert( "The speaker you chose isn't there - playing through the system's default.", "is-info" );
   }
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

   await audio_speaker_use( );

   if( g_audio !== now )
      return;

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

      // NOTE: Safari may take a place only once it is playing.
      place = g_audio_places[ about.key ] || 0;

      if( Math.abs( g_audio_element.currentTime - place ) > 0.5 )
         g_audio_element.currentTime = place;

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

function audio_forget_url( file )
{
   if( file.chat_url )
      URL.revokeObjectURL( file.chat_url );

   delete file.chat_url;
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

      if( g_voice_kept[ holder.audio_file.voice_room ] !== holder.audio_file )
         audio_forget_url( holder.audio_file );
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
