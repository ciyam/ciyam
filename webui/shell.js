// Copyright (c) 2026 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file
// license.txt in the root project directory or
// http://www.opensource.org/licenses/mit-license.php.

// NOTE: The shell an app's pages share (2026-10-26: consistency across the apps) - "shell.css". Each page builds its own
// into the same markup: beside the app rail ("apps_rail_build( )" in "apps.js", 2026-12-04) a side menu ("shell_rail") of the page's
// sections, and a top bar. On a phone the sections are a page of their own ("is-list", "shell_list_mode( )") with the apps' bar
// under it, and a section a page with "<" back to them ("rail_open"), marked when a section needs you ("shell_attention( )") - as the
// chat's rooms and a room are. Moved out of Home for My account; a drawer behind a menu button until 2026-12-04.

const c_shell_icons = {
   home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
   chat: "M4 5h16v11H8l-4 4z",
   account: "M19 20v-1a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v1M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
   people: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M21 19v-1a4 4 0 0 0-3-3.9M16 5.1a3 3 0 0 1 0 5.8",
   console: "M4 6l5 5-5 5M12 18h8",
   overview: "M12 14l4-4M3.5 18a9 9 0 1 1 17 0",
   keys: "M15 7a4 4 0 1 1-3.5 6L4 20.5H2v-3l7.5-7.5A4 4 0 0 1 15 7z",
   // NOTE: Two keys on a ring, side by side (2026-12-06) - My account's Your keys ("account.js").
   keyring: "M12.1 4.5a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0M10 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9.1 10.1l8.5 8.5M12.7 13.7l1.4-1.4"
    + "M14 15l1.4-1.4M15.3 6.2a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0M14.5 8.2l6.5 6.5M17.3 11l1.4-1.4M18.6 12.3l1.4-1.4",
   logs: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
   shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4",
   health: "M3 12h4l3-8 4 16 3-8h4",
   alerts: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0",
   profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0",
   files: "M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z",
   // NOTE: A person on a card, another card behind it (2026-12-06).
   contacts: "M3.5 16.5V6.5a3 3 0 0 1 3-3h10.5M7.5 10.5a3 3 0 0 1 3-3h7.5a3 3 0 0 1 3 3v7.5a3 3 0 0 1-3 3h-7.5a3 3 0 0 1-3-3z"
    + "M16.8 12.8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M10.6 19.6a3.7 3.7 0 0 1 7.2 0",
   devices: "M4 5h12v9H4zM2 18h16M19 9h3v10h-3z",
   notify: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0",
   password: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4M12 15v2",
   // NOTE: Three sliders (2026-12-06) - My account's Preferences.
   preferences: "M3 6h10M17 6h4M3 12h4M11 12h10M3 18h12M19 18h2M17 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M11 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0"
    + "M19 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0"
};

function shell_icon( name, size )
{
   var svg = document.createElementNS( "http://www.w3.org/2000/svg", "svg" );

   svg.setAttribute( "width", String( size || 18 ) );
   svg.setAttribute( "height", String( size || 18 ) );
   svg.setAttribute( "viewBox", "0 0 24 24" );
   svg.setAttribute( "fill", "none" );
   svg.setAttribute( "stroke", "currentColor" );
   svg.setAttribute( "stroke-width", "1.8" );
   svg.setAttribute( "stroke-linecap", "round" );
   svg.setAttribute( "stroke-linejoin", "round" );
   svg.setAttribute( "aria-hidden", "true" );

   var path = document.createElementNS( "http://www.w3.org/2000/svg", "path" );

   path.setAttribute( "d", c_shell_icons[ name ] || "" );

   svg.appendChild( path );

   return svg;
}

// NOTE: An app opens in this tab, or a new one with ctrl or cmd and click or the middle button ("apps_go( )").
function shell_bind_link( item, on_click )
{
   item.addEventListener( "click", function( event )
   {
      event.preventDefault( );

      on_click( event );
   } );

   item.addEventListener( "auxclick", function( event )
   {
      if( event.button !== 1 )
         return;

      event.preventDefault( );

      on_click( event );
   } );
}

// NOTE: One of the page's own sections - in this tab always, its "#..." the address a reload comes back to.
function shell_bind_section( item, on_click )
{
   item.addEventListener( "click", function( event )
   {
      event.preventDefault( );

      on_click( event );
   } );
}

// NOTE: An item of the side menu - an app ("is_app") or one of the page's sections; "icon" another than its key's, where one is.
function shell_rail_item( key, title, is_app, on_click, icon )
{
   var item = document.createElement( "a" );

   item.className = "shell-rail-item";
   item.href = "#" + key;
   item.dataset.key = key;

   item.appendChild( shell_icon( icon || key ) );

   var label = document.createElement( "span" );

   label.className = "shell-rail-label";
   label.textContent = title;

   item.appendChild( label );

   if( is_app )
      shell_bind_link( item, on_click );
   else
      shell_bind_section( item, on_click );

   return item;
}

// NOTE: The items for "keys" marked as where the page is.
function shell_mark( keys )
{
   document.querySelectorAll( ".shell-rail-item" ).forEach( function( item )
   {
      var current = ( keys.indexOf( item.dataset.key ) >= 0 );

      item.classList.toggle( "is-current", current );

      if( current )
         item.setAttribute( "aria-current", "page" );
      else
         item.removeAttribute( "aria-current" );
   } );
}

// NOTE: Who is signed in, at the foot of the side menu - the same initial and colour as the chat gives them.
function shell_show_user( name, role )
{
   var avatar = document.getElementById( "rail_avatar" );

   avatar.textContent = user_initial( name );
   avatar.style.background = "var(--color-sender-" + sender_colour_index( name ) + ")";

   document.getElementById( "rail_name" ).textContent = name;
   document.getElementById( "rail_role" ).textContent = role;
}

// NOTE: The side menu as a drawer, closed - since 2026-12-04 a phone has the sections as a page of their own ("shell_list_mode( )"),
// and "rail_open" is the way back to them, so nothing opens it; kept closed as a page goes to a section.
function shell_close_rail( )
{
   document.getElementById( "shell_rail" ).classList.remove( "is-open" );
   document.getElementById( "rail_scrim" ).hidden = true;
}

// NOTE: The menu's button on a phone marked while a section in the menu has a badge - Your keys, Health - as the sections are seen
// only in the menu there (2026-10-28): amber, red when one is a problem, and said to a screen reader. The apps' badges are
// left out - the chat's count is in the bottom bar. Kept up by watching the badges, so nothing showing one need say so.
function shell_attention( )
{
   var badges = Array.prototype.slice.call( document.querySelectorAll( "#rail_sections .shell-badge" ) ).filter( function( badge )
   {
      return !badge.hidden;
   } );

   var button = document.getElementById( "rail_open" );
   var dot = document.getElementById( "rail_attention" );

   dot.hidden = ( badges.length === 0 );
   dot.classList.toggle( "is-problem", badges.some( function( badge ) { return badge.classList.contains( "is-problem" ); } ) );

   button.setAttribute( "aria-label", ( badges.length > 0 ) ? "Back to the sections - something needs you" : "Back to the sections" );
}

// NOTE: On a phone, the sections as a page of their own - or a section, with "<" back to them.
function shell_is_list( )
{
   return document.getElementById( "app_view" ).classList.contains( "is-list" );
}

function shell_list_mode( on )
{
   document.getElementById( "app_view" ).classList.toggle( "is-list", !!on );
}

// NOTE: Once, as the page starts - the back button (and its mark), the scrim and Escape. "on_back" - the page's own going back to
// its sections, which keeps its address in step.
function shell_install( on_back )
{
   var dot = document.createElement( "span" );

   dot.className = "shell-menu-dot";
   dot.id = "rail_attention";
   dot.hidden = true;
   dot.setAttribute( "aria-hidden", "true" );

   document.getElementById( "rail_open" ).appendChild( dot );

   new MutationObserver( shell_attention ).observe( document.getElementById( "rail_sections" ),
    { subtree: true, childList: true, attributes: true, attributeFilter: [ "hidden", "class" ] } );

   document.getElementById( "rail_open" ).addEventListener( "click", function( ) { on_back( ); } );
   document.getElementById( "rail_scrim" ).addEventListener( "click", shell_close_rail );

   document.addEventListener( "keydown", function( event )
   {
      if( ( event.key === "Escape" ) && document.getElementById( "shell_rail" ).classList.contains( "is-open" ) )
         shell_close_rail( );
   } );
}
