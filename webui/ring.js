// Copyright (c) 2026 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: A call ringing on every app's page, not the chat alone (2026-12-21) - Home, My account and the console ask the node every few
// seconds which call is ringing for this person (its "ring", kept from the caller's), and show the chat's own card over the page with
// Answer and Decline, the ring, a notification and, in the desktop app, its window brought up. Answer opens the chat on the call's
// direct message, which answers it as it rings there ("answer_note( )") - only the chat has the keys to open the call. Decline tells
// the node, which tells the caller. The chat rings for itself ("chat_call.js"), and shares the ring's sound from here.
//
// Needs "chat_parse.js" ("parse_ring_reply( )", "call_ring_text( )", "answer_note( )", "ring_choice( )", "c_room_hash_prefix"),
// "signin.js" ("signin_desktop_app( )"), "apps.js" ("apps_go( )") and the page's "ciyam"; "notify.js" for the notification, where the
// page has it. Its look is the chat's call card ("chat-call-invite" in "chat.css").

const c_ring_watch_ms = 3000;

var g_ring_timer = null;

var g_ring_asking = false;

// NOTE: The ring shown - { room, caller } - or null.
var g_ring_last = { room: "", at: 0 };
var g_ring_shown = null;

// NOTE: Rings declined here ("<room> <caller>"), not shown again while the node still has them.
var g_ring_declined = { };

var g_ring_audio = null;
var g_ring_sound = null;

// NOTE: What a sound tried in Preferences goes through ("ring_sound_try( )"), or null.
var g_ring_trying = null;

var g_ring_notification = null;

// NOTE: One struck note of a marimba at "at" into "level", "loudest" at its peak and dying away over "lasts" seconds - a pure tone with
// the bar's fourth and tenth partials, quieter and shorter. Pure tones are soft on a small speaker; the partials give the strike that carries.
function ring_marimba( context, level, pitch, at, loudest, lasts )
{
   [ [ 1, 1, 1 ], [ 4, 0.12, 0.25 ], [ 10, 0.03, 0.1 ] ].forEach( function( partial )
   {
      var gain = context.createGain( );
      var tone = context.createOscillator( );
      var ends = at + lasts * partial[ 2 ];

      gain.gain.setValueAtTime( 0, at );
      gain.gain.linearRampToValueAtTime( loudest * partial[ 1 ], at + 0.004 );
      gain.gain.exponentialRampToValueAtTime( 0.0001, ends );
      gain.connect( level );

      tone.type = "sine";
      tone.frequency.value = pitch * partial[ 0 ];
      tone.connect( gain );
      tone.start( at );
      tone.stop( ends + 0.1 );
   } );
}

// NOTE: One gong of a telephone's bell at "at" into "level" - struck "strikes" times, "apart" seconds between them, dying away a little
// after each and then away. A gong's partials are no harmonics of it, which is what makes it a bell; the higher ones die sooner.
function ring_gong( context, level, pitch, at, strikes, apart, loudest )
{
   [ [ 1, 1, 0.7 ], [ 2.62, 0.4, 0.4 ], [ 4.8, 0.12, 0.2 ] ].forEach( function( partial )
   {
      var gain = context.createGain( );
      var tone = context.createOscillator( );
      var peak = loudest * partial[ 1 ];
      var last = at + ( strikes - 1 ) * apart;

      gain.gain.setValueAtTime( 0.0001, at );

      for( var i = 0; i < strikes; i++ )
      {
         gain.gain.linearRampToValueAtTime( peak, at + i * apart + 0.002 );

         if( i < strikes - 1 )
            gain.gain.exponentialRampToValueAtTime( peak * 0.4, at + ( i + 1 ) * apart );
      }

      gain.gain.exponentialRampToValueAtTime( 0.0001, last + partial[ 2 ] );
      gain.connect( level );

      tone.type = "sine";
      tone.frequency.value = pitch * partial[ 0 ];
      tone.connect( gain );
      tone.start( at );
      tone.stop( last + partial[ 2 ] + 0.05 );
   } );
}

// NOTE: One tone at "at" into "level", held at "loudest" for "lasts" seconds - with its octave and twelfth, quieter, unless "plain", as a
// tone this low by itself is hardly heard on a small speaker.
function ring_tone( context, level, pitch, at, loudest, lasts, plain )
{
   ( plain ? [ [ 1, 1 ] ] : [ [ 1, 1 ], [ 2, 0.3 ], [ 3, 0.12 ] ] ).forEach( function( partial )
   {
      var gain = context.createGain( );
      var tone = context.createOscillator( );

      gain.gain.setValueAtTime( 0, at );
      gain.gain.linearRampToValueAtTime( loudest * partial[ 1 ], at + 0.02 );
      gain.gain.setValueAtTime( loudest * partial[ 1 ], at + lasts );
      gain.gain.linearRampToValueAtTime( 0, at + lasts + 0.05 );
      gain.connect( level );

      tone.type = "sine";
      tone.frequency.value = pitch * partial[ 0 ];
      tone.connect( gain );
      tone.start( at );
      tone.stop( at + lasts + 0.1 );
   } );
}

// NOTE: The ring chosen for this device ("ring_choice( )") - read as each ring sounds, so a change is heard at the next.
function ring_get( )
{
   try
   {
      return ring_choice( localStorage.getItem( c_ring_key ) );
   }
   catch( e )
   {
      return ring_choice( null );
   }
}

function ring_set( choice )
{
   try
   {
      if( ring_choice( choice ) === ring_choice( null ) )
         localStorage.removeItem( c_ring_key );
      else
         localStorage.setItem( c_ring_key, choice );
   }
   catch( e )
   {
   }
}

function ring_back_telephone( context, level, at )
{
   [ 0, 0.6 ].forEach( function( start )
   {
      [ 400, 450 ].forEach( function( pitch ) { ring_tone( context, level, pitch, at + start, 0.06, 0.4, true ); } );
   } );
}

// NOTE: What each choice sounds like ("c_ring_choices"), made here (no sound file, and nothing fetched) - "ring" for the one called, "back"
// for what the caller hears while it rings, quieter and lower, told apart from the ring.
//   marimba - four notes, G and E twice, 0.16 s apart (2026-12-19); back, the same an octave lower and softer, G and E once.
//   telephone - a 1950s telephone's bell (asked for, 2026-12-23): two gongs struck in turn, 25 times a second each, for 0.4 s and again after
//    0.2 s; back, what its caller heard - 400 and 450 Hz together, twice.
//   tones - the sounds until 2026-12-19 (asked for back, 2026-12-22): two tones of 440 Hz, louder than they were; back, a telephone's 400 and
//    450 Hz together, twice, as it was.
const c_ring_sounds =
{
   marimba:
   {
      ring: function( context, level, at )
      {
         [ 784, 659, 784, 659 ].forEach( function( pitch, i ) { ring_marimba( context, level, pitch, at + i * 0.16, 0.45, 0.45 ); } );
      },

      back: function( context, level, at )
      {
         [ 392, 330 ].forEach( function( pitch, i ) { ring_marimba( context, level, pitch, at + i * 0.28, 0.25, 0.7 ); } );
      }
   },

   telephone:
   {
      ring: function( context, level, at )
      {
         [ 0, 0.6 ].forEach( function( start )
         {
            ring_gong( context, level, 1120, at + start, 10, 0.04, 0.2 );
            ring_gong( context, level, 1400, at + start + 0.02, 10, 0.04, 0.2 );
         } );
      },

      back: ring_back_telephone
   },

   tones:
   {
      ring: function( context, level, at )
      {
         [ 0, 0.5 ].forEach( function( start ) { ring_tone( context, level, 440, at + start, 0.45, 0.35 ); } );
      },

      back: ring_back_telephone
   }
};

// NOTE: One ring, or with "back" one ring back, as chosen for this device or as "choice".
function ring_notes( context, level, back, choice )
{
   var sound = c_ring_sounds[ choice ? ring_choice( choice ) : ring_get( ) ];

   ( back ? sound.back : sound.ring )( context, level, context.currentTime + 0.05 );
}

function ring_audio( )
{
   if( ( g_ring_audio === null ) && window.AudioContext )
   {
      try
      {
         g_ring_audio = new AudioContext( );
      }
      catch( e )
      {
         g_ring_audio = null;
      }
   }

   if( ( g_ring_audio !== null ) && ( g_ring_audio.state !== "running" ) )
      g_ring_audio.resume( ).catch( function( ) { } );

   return g_ring_audio;
}

// NOTE: As the chat's ("call_audio_unlock( )") - a browser lets a page make sound only once it has been used, so on every tap, click and
// key press while it can't, a moment of silence begun during it.
function ring_audio_unlock( )
{
   if( ( g_ring_audio !== null ) && ( g_ring_audio.state === "running" ) )
      return;

   var context = ring_audio( );

   if( context === null )
      return;

   try
   {
      var silence = context.createBufferSource( );

      silence.buffer = context.createBuffer( 1, 1, 22050 );
      silence.connect( context.destination );
      silence.start( 0 );
   }
   catch( e )
   {
   }
}

// NOTE: One ring of "choice", to hear it (Preferences).
function ring_try( choice )
{
   return ring_sound_try( function( context, level ) { ring_notes( context, level, false, choice ); } );
}

// NOTE: A sound to hear - one tried before it stopped.
async function ring_sound_try( play )
{
   var context = ring_audio( );

   if( context === null )
      return;

   if( g_ring_trying !== null )
      g_ring_trying.disconnect( );

   var level = context.createGain( );

   level.connect( context.destination );

   g_ring_trying = level;

   try
   {
      await context.resume( );
   }
   catch( e )
   {
      return;
   }

   if( g_ring_trying === level )
      play( context, level );
}

// NOTE: A new message's sound, with the chat's notification of it (2026-12-22) - chosen for this device ("chime_choice( )").
function chime_get( )
{
   try
   {
      return chime_choice( localStorage.getItem( c_chime_key ) );
   }
   catch( e )
   {
      return chime_choice( null );
   }
}

function chime_set( choice )
{
   try
   {
      if( chime_choice( choice ) === chime_choice( null ) )
         localStorage.removeItem( c_chime_key );
      else
         localStorage.setItem( c_chime_key, choice );
   }
   catch( e )
   {
   }
}

// NOTE: What each choice sounds like ("c_chime_choices"; none for "none") - short, and quieter than a call's ring.
//   chime - two soft bell notes going down, E and B, the second left to ring; a room's call begun goes up ("call_chime( )").
//   pop - one drop of a note, over almost as it begins.
const c_chime_sounds =
{
   chime: function( context, level, at )
   {
      ring_marimba( context, level, 1319, at, 0.25, 0.5 );
      ring_marimba( context, level, 988, at + 0.13, 0.25, 0.9 );
   },

   pop: function( context, level, at )
   {
      var gain = context.createGain( );
      var tone = context.createOscillator( );

      gain.gain.setValueAtTime( 0, at );
      gain.gain.linearRampToValueAtTime( 0.4, at + 0.01 );
      gain.gain.exponentialRampToValueAtTime( 0.0001, at + 0.16 );
      gain.connect( level );

      tone.type = "sine";
      tone.frequency.setValueAtTime( 420, at );
      tone.frequency.exponentialRampToValueAtTime( 900, at + 0.09 );
      tone.connect( gain );
      tone.start( at );
      tone.stop( at + 0.2 );
   }
};

function chime_notes( context, level, choice )
{
   var sound = c_chime_sounds[ choice ];

   if( sound )
      sound( context, level, context.currentTime + 0.05 );
}

function chime_try( choice )
{
   return ring_sound_try( function( context, level ) { chime_notes( context, level, choice ); } );
}

// NOTE: The sound chosen, as a notification is shown - through "context", the page's own. Whether the notification itself is to be
// silent: not where this page can't make sound (not used yet), as the computer's own is then all there is.
function chime_play( context )
{
   var choice = chime_get( );

   if( choice === c_chime_none )
      return true;

   if( ( context === null ) || ( context.state !== "running" ) )
      return false;

   var now = Date.now( );

   try
   {
      if( !chime_due( localStorage.getItem( c_chime_at_key ), now ) )
         return true;

      localStorage.setItem( c_chime_at_key, String( now ) );
   }
   catch( e )
   {
   }

   chime_notes( context, context.destination, choice );

   return true;
}

// NOTE: Ringing every three seconds, as the chat does - each ring through one level, disconnected to stop it.
function ring_sound( on )
{
   if( g_ring_sound !== null )
   {
      window.clearInterval( g_ring_sound.timer );

      try
      {
         g_ring_sound.level.disconnect( );
      }
      catch( e )
      {
      }

      g_ring_sound = null;
   }

   if( !on )
      return;

   var context = ring_audio( );

   if( context === null )
      return;

   var level = context.createGain( );

   level.connect( context.destination );

   var ring = function( )
   {
      // NOTE: Not while the context is held - else the rings missed would all sound at once as it runs.
      if( context.state === "running" )
         ring_notes( context, level, false );
   };

   g_ring_sound = { level: level, timer: window.setInterval( ring, 3000 ) };

   ring( );
}

// NOTE: Begun once signed in, on every app's page but the chat's ("apps_refresh( )") - asking until the session ends.
function ring_watch( )
{
   if( g_ring_timer !== null )
      return;

   [ "click", "keydown", "touchend" ].forEach( function( kind )
   {
      document.addEventListener( kind, ring_audio_unlock, true );
   } );

   g_ring_timer = window.setInterval( ring_ask, c_ring_watch_ms );

   ring_ask( );
}

function ring_url( room )
{
   return ciyam.get_cws_url( ) + "/ring?access=" + ciyam.access + "&device=" + ciyam.device + "&format=text"
    + ( room ? "&options=" + encodeURIComponent( "room=" + room ) : "" ) + "&session=" + ciyam.sessid;
}

// NOTE: Which call is ringing, asked apart from the page's own requests (as "apps_keys_ask( )" is) - none once signed out.
async function ring_ask( )
{
   if( g_ring_asking )
      return;

   if( ciyam.sessid === "" )
   {
      ring_show( null );

      return;
   }

   g_ring_asking = true;

   var asked = ciyam.sessid;
   var ring = null;

   try
   {
      var answer = await fetch( ring_url( "" ) );

      ring = answer.ok ? parse_ring_reply( await answer.text( ) ) : null;
   }
   catch( e )
   {
      ring = null;
   }
   finally
   {
      g_ring_asking = false;
   }

   if( ciyam.sessid !== asked )
      return;

   if( ring === null )
      g_ring_declined = { };
   else if( call_elsewhere( ) !== null )
      ring = null;
   else if( g_ring_declined.hasOwnProperty( ring.room + " " + ring.caller ) )
      ring = null;

   ring_show( ring );
}

// NOTE: The card over the page as the chat's ("call_ring_card( )"), made the first time it is needed.
function ring_card( )
{
   var card = document.getElementById( "ring_card" );

   if( card !== null )
      return card;

   card = document.createElement( "section" );
   card.className = "chat-call-invite";
   card.id = "ring_card";
   card.hidden = true;
   card.setAttribute( "aria-label", "A call is ringing" );
   card.setAttribute( "aria-live", "polite" );

   var icon = document.createElement( "span" );
   var svg = document.createElementNS( "http://www.w3.org/2000/svg", "svg" );
   var path = document.createElementNS( "http://www.w3.org/2000/svg", "path" );

   icon.className = "chat-call-invite-icon";
   icon.setAttribute( "aria-hidden", "true" );

   svg.setAttribute( "viewBox", "0 0 16 16" );
   svg.setAttribute( "width", "18" );
   svg.setAttribute( "height", "18" );
   svg.setAttribute( "focusable", "false" );

   path.setAttribute( "d", "M4.2 1.8l1.9 2.6-1.2 1.6a8.6 8.6 0 0 0 5.1 5.1l1.6-1.2 2.6 1.9-.9 2.2c-.3.6-1 .9-1.7.7A12.4 12.4 0 0 1 1.3 4.6"
    + "c-.2-.7.1-1.4.7-1.7z" );
   path.setAttribute( "fill", "currentColor" );

   svg.appendChild( path );
   icon.appendChild( svg );

   var text = document.createElement( "span" );

   text.className = "chat-call-invite-text";
   text.id = "ring_card_text";

   var actions = document.createElement( "span" );
   var decline = document.createElement( "button" );
   var answer = document.createElement( "button" );

   actions.className = "chat-call-invite-actions";

   decline.type = "button";
   decline.className = "chat-call-invite-dismiss";
   decline.id = "ring_card_decline";
   decline.textContent = "Decline";
   decline.onclick = do_ring_decline;

   answer.type = "button";
   answer.className = "chat-call-invite-join";
   answer.id = "ring_card_answer";
   answer.textContent = "Answer";
   answer.onclick = function( ) { do_ring_answer( false ); };

   actions.appendChild( decline );
   actions.appendChild( answer );

   // NOTE: The arrow by Answer - in its own tab or this one, whichever Preferences doesn't say (2026-12-24, "call_tab.js").
   var pair = document.createElement( "span" );
   var how = document.createElement( "button" );
   var other = document.createElement( "button" );

   pair.className = "chat-call-invite-how";

   how.type = "button";
   how.className = "chat-call-invite-arrow";
   how.id = "ring_card_how";
   how.title = "Another way to answer";
   how.setAttribute( "aria-label", how.title );
   how.setAttribute( "aria-expanded", "false" );
   how.textContent = "\u25BE";
   how.onclick = function( ) { ring_other_show( other.hidden ); };

   other.type = "button";
   other.className = "chat-call-invite-other";
   other.id = "ring_card_other";
   other.hidden = true;
   other.onclick = function( ) { do_ring_answer( true ); };

   pair.appendChild( how );
   pair.appendChild( other );
   actions.appendChild( pair );

   card.appendChild( icon );
   card.appendChild( text );
   card.appendChild( actions );

   document.body.appendChild( card );

   return card;
}

function ring_other_show( open )
{
   var other = document.getElementById( "ring_card_other" );

   other.textContent = call_tab_other_text( );
   other.hidden = !open;

   document.getElementById( "ring_card_how" ).hidden = !call_tab_possible( );
   document.getElementById( "ring_card_how" ).setAttribute( "aria-expanded", open ? "true" : "false" );

   if( open )
      other.focus( );
}

// NOTE: "ring" ({ room, caller }) shown, or null for none - the card, the ring, a notification and the desktop app told as it begins,
// all stopped as it ends.
function ring_show( ring )
{
   var same = ( ring !== null ) && ( g_ring_shown !== null ) && ( ring.room === g_ring_shown.room ) && ( ring.caller === g_ring_shown.caller );

   if( same || ( ( ring === null ) && ( g_ring_shown === null ) ) )
      return;

   var desktop = ( typeof signin_desktop_app === "function" ) ? signin_desktop_app( ) : null;

   if( g_ring_shown !== null )
      g_ring_last = { room: g_ring_shown.room, at: Date.now( ) };

   g_ring_shown = ring;

   if( ring === null )
   {
      var card = document.getElementById( "ring_card" );

      if( card !== null )
         card.hidden = true;

      ring_sound( false );

      if( g_ring_notification !== null )
      {
         try
         {
            g_ring_notification.close( );
         }
         catch( e )
         {
         }

         g_ring_notification = null;
      }

      if( desktop !== null )
         desktop.ringing( "" );

      return;
   }

   // NOTE: The caller by their display name where they have one (2026-12-21) - asked of the node, the card said again once known.
   var said = call_ring_text( person_name( ring.caller, g_displays ), null, false );

   ring_card( );

   document.getElementById( "ring_card_text" ).textContent = said;

   displays_load( [ ring.caller ], function( )
   {
      if( g_ring_shown === ring )
         document.getElementById( "ring_card_text" ).textContent = call_ring_text( person_name( ring.caller, g_displays ), null, false );
   } );

   ring_other_show( false );

   document.getElementById( "ring_card" ).dataset.room = ring.room;
   document.getElementById( "ring_card" ).hidden = false;

   ring_sound( true );

   ring_notify( said, ring.room );

   if( desktop !== null )
      desktop.ringing( said );
}

// NOTE: Whether a call is ringing from this room, or was less than "within" ms ago.
function ring_lately( room, within )
{
   return ( ( g_ring_shown !== null ) && ( g_ring_shown.room === room ) )
    || ( ( g_ring_last.room === room ) && ( ( Date.now( ) - g_ring_last.at ) < within ) );
}

// NOTE: As the chat's - the room's own tag, so the chat's notification for the same call (open in another tab) takes its place.
function ring_notify( said, room )
{
   if( ( typeof notify_is_on !== "function" ) || !notify_is_on( ) || document.hasFocus( ) )
      return;

   try
   {
      g_ring_notification = new Notification( said, { body: "Answer or decline it on the page.", tag: "ciyam-chat-room-" + room, renotify: true } );

      g_ring_notification.onclick = function( )
      {
         window.focus( );

         if( signin_desktop_app( ) !== null )
            signin_desktop_app( ).show( );

         this.close( );
      };
   }
   catch( e )
   {
      g_ring_notification = null;
   }
}

// NOTE: In the call's own tab, this page left as it is, or here - "other" for the way Preferences doesn't say. Here too if the browser
// wouldn't open a tab.
function do_ring_answer( other )
{
   if( g_ring_shown === null )
      return;

   // NOTE: Another call begun since it was shown - that one is not to be lost for this.
   if( call_elsewhere( ) !== null )
   {
      ring_show( null );

      tell_dialog( { title: "You're in a call", text: "It is in another " + call_tab_word( ) + " - end it there before answering another." } );

      return;
   }

   var ring = g_ring_shown;
   var room = ring.room;

   if( call_tab_wanted( other ) && call_tab_answer( room ) )
   {
      // NOTE: It rings on until that tab has answered it - not here.
      g_ring_declined[ ring.room + " " + ring.caller ] = true;

      ring_show( null );

      return;
   }

   ring_show( null );

   try
   {
      window.localStorage.setItem( c_answer_key, answer_note( room, ciyam.username, Date.now( ) ) );
   }
   catch( e )
   {
   }

   apps_go( "chat", c_room_hash_prefix + room );
}

// NOTE: Told to the node, which the caller's chat asks while it rings ("call_ring_declined( )") - not shown again meanwhile.
function do_ring_decline( )
{
   if( g_ring_shown === null )
      return;

   var ring = g_ring_shown;

   g_ring_declined[ ring.room + " " + ring.caller ] = true;

   ring_show( null );

   fetch( ring_url( ring.room ), { method: "DELETE" } ).catch( function( ) { } );
}

window.addEventListener( "storage", function( event )
{
   if( ( ( event.key === c_ring_key ) || ( event.key === c_chime_key ) || ( event.key === null ) ) && ( typeof on_ring_changed === "function" ) )
      on_ring_changed( );
} );
