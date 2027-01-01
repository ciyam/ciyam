// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: The app's first page - the node's address typed and handed to the app, which checks it answers before opening it.

"use strict";

function start_say( text )
{
   var said = document.getElementById( "start_said" );

   said.textContent = text;
   said.hidden = ( text === "" );

   document.getElementById( "start_node" ).setAttribute( "aria-invalid", ( text === "" ) ? "false" : "true" );
}

async function do_start_open( event )
{
   event.preventDefault( );

   var field = document.getElementById( "start_node" );
   var button = document.getElementById( "start_open" );

   if( field.value.trim( ) === "" )
   {
      start_say( "Enter the node's address." );

      field.focus( );

      return;
   }

   start_say( "" );

   button.disabled = true;
   button.textContent = "Opening…";

   var said = "";

   try
   {
      said = await window.desktop.choose_node( field.value );
   }
   catch( e )
   {
      said = "The node couldn't be opened.";
   }

   button.disabled = false;
   button.textContent = "Open";

   if( said !== "" )
   {
      start_say( said );

      field.focus( );
   }
}

function start_build( )
{
   var given = new URLSearchParams( window.location.search );
   var field = document.getElementById( "start_node" );

   field.value = given.get( "node" ) || "";

   start_say( given.get( "said" ) || "" );

   document.getElementById( "start_form" ).addEventListener( "submit", do_start_open );

   field.focus( );
   field.select( );
}

start_build( );
