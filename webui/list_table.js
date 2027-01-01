// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: What a page's lists share (2026-12-01) - People on Home and Your files on My account: what went wrong with a request, the
// column headers that sort a list, and a row's menu. Each page loads it before its own scripts.

// NOTE: What went wrong with a request, in words - "" if nothing did.
function request_problem( response )
{
   if( is_timeout_response( response ) )
      return "The server didn't answer in time - try again.";

   if( is_error_response( response ) )
      return error_text( response );

   return "";
}

// NOTE: A list's column headers made to sort it (2026-11-29: Files and People alike) - each "th" with a "data-sort" key holds a
// button; chosen, "chosen( sort )" is given the next sort ("sort_chosen( )"), the same column turning it round.
function install_sort_headers( table_id, descending_first, current, chosen )
{
   document.querySelectorAll( "#" + table_id + " th[data-sort] .home-sort" ).forEach( function( button )
   {
      button.addEventListener( "click", function( ) { chosen( sort_chosen( current( ), button.parentElement.dataset.sort, descending_first ) ); } );
   } );
}

// NOTE: Which column a list is sorted by, and which way - "aria-sort" on its header, read aloud and drawn as its arrow.
function show_sort_headers( table_id, sort )
{
   document.querySelectorAll( "#" + table_id + " th[data-sort]" ).forEach( function( header )
   {
      header.setAttribute( "aria-sort", ( header.dataset.sort === sort.key ) ? ( sort.descending ? "descending" : "ascending" ) : "none" );
   } );
}

// NOTE: A row's menu - a person's in People (2026-11-08), a file's in Your files (2026-11-29) - one open at a time. Placed against the
// window under its button, or over it where there is no room below, as the table's own box scrolls sideways and would cut it off;
// closed by a click elsewhere, Escape, Tab, or the page moving.
var g_row_menu = null;

function toggle_row_menu( row )
{
   var open = ( g_row_menu === row );

   close_row_menu( false );

   if( open )
      return;

   var more = row.querySelector( ".account-more" );
   var menu = row.querySelector( ".account-more-menu" );

   g_row_menu = row;

   menu.hidden = false;
   more.setAttribute( "aria-expanded", "true" );

   var at = more.getBoundingClientRect( );
   var height = menu.offsetHeight;
   var below = ( at.bottom + 4 + height <= window.innerHeight ) || ( at.top - 4 - height < 0 );

   menu.style.position = "fixed";
   menu.style.top = ( below ? at.bottom + 4 : at.top - 4 - height ) + "px";
   menu.style.left = Math.max( 8, at.right - menu.offsetWidth ) + "px";
   menu.style.right = "auto";

   var first = row_menu_items( row )[ 0 ];

   if( first )
      first.focus( );
}

function close_row_menu( focus_button )
{
   var row = g_row_menu;

   g_row_menu = null;

   if( row === null )
      return;

   row.querySelector( ".account-more-menu" ).hidden = true;
   row.querySelector( ".account-more" ).setAttribute( "aria-expanded", "false" );

   if( focus_button )
      row.querySelector( ".account-more" ).focus( );
}

function row_menu_items( row )
{
   // NOTE: Not one the page's width leaves out either (People's Show PIN, a phone's only).
   return Array.from( row.querySelectorAll( ".account-more-menu [role=menuitem]" ) ).filter( function( button )
   {
      return !button.hidden && ( button.getClientRects( ).length > 0 );
   } );
}

document.addEventListener( "click", function( event )
{
   if( ( g_row_menu !== null ) && !g_row_menu.querySelector( ".account-row-actions" ).contains( event.target ) )
      close_row_menu( false );
} );

document.addEventListener( "keydown", function( event )
{
   if( g_row_menu === null )
      return;

   var items = row_menu_items( g_row_menu );
   var at = items.indexOf( document.activeElement );

   if( event.key === "Escape" )
   {
      event.preventDefault( );
      close_row_menu( true );
   }
   else if( event.key === "Tab" )
      close_row_menu( false );
   else if( ( ( event.key === "ArrowDown" ) || ( event.key === "ArrowUp" ) ) && ( items.length > 0 ) )
   {
      var down = ( event.key === "ArrowDown" );
      var next = ( at < 0 ) ? ( down ? 0 : items.length - 1 ) : ( at + ( down ? 1 : -1 ) );

      event.preventDefault( );
      items[ ( next + items.length ) % items.length ].focus( );
   }
} );

window.addEventListener( "resize", function( ) { close_row_menu( false ); } );
window.addEventListener( "scroll", function( ) { close_row_menu( false ); }, true );
