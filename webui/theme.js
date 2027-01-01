// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Light, dark or as the device is set (2026-12-01) - kept for the device, as every app shares it, and set as the page's
// "data-theme", which the tokens follow ("tokens.css", "chat_tokens.css", "chat_format.css"). Loaded first in each page's head, so
// the page is never drawn in the other one first. "Reset this device" clears it with the rest.

const c_theme_key = "cws.theme";

const c_theme_choices = [ "device", "light", "dark" ];

// NOTE: The choice kept - "device" for none, or anything else.
function theme_choice( kept )
{
   return ( ( kept === "light" ) || ( kept === "dark" ) ) ? kept : "device";
}

// NOTE: The next choice, for a menu that steps through them.
function theme_next( choice )
{
   return c_theme_choices[ ( c_theme_choices.indexOf( theme_choice( choice ) ) + 1 ) % c_theme_choices.length ];
}

function theme_label( choice )
{
   var choice_now = theme_choice( choice );

   return ( choice_now === "device" ) ? "Match this device" : ( ( choice_now === "light" ) ? "Light" : "Dark" );
}

function theme_get( )
{
   try
   {
      return theme_choice( localStorage.getItem( c_theme_key ) );
   }
   catch( e )
   {
      return "device";
   }
}

function theme_apply( )
{
   var choice = theme_get( );

   if( choice === "device" )
      document.documentElement.removeAttribute( "data-theme" );
   else
      document.documentElement.setAttribute( "data-theme", choice );
}

// NOTE: Kept and shown at once - other tabs follow from the storage event below.
function theme_set( choice )
{
   try
   {
      if( theme_choice( choice ) === "device" )
         localStorage.removeItem( c_theme_key );
      else
         localStorage.setItem( c_theme_key, choice );
   }
   catch( e )
   {
   }

   theme_apply( );
}

if( typeof document !== "undefined" )
{
   theme_apply( );

   window.addEventListener( "storage", function( event )
   {
      if( ( event.key === c_theme_key ) || ( event.key === null ) )
      {
         theme_apply( );

         if( typeof on_theme_changed === "function" )
            on_theme_changed( );
      }
   } );
}

if( typeof module !== "undefined" )
{
   module.exports = {
      theme_next: theme_next,
      theme_label: theme_label,
      theme_choice: theme_choice
   };
}
