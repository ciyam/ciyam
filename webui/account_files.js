// Copyright (c) 2026 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Your files - "home_parse.js" has what the list shows and its tests, "list_table.js" its sort and row menus.

// ====================================================================
// Your files (2026-11-28 on Home, on My account since 2026-12-01) - each person's own files on the node
// ====================================================================

// NOTE: The node's "upload" with a session puts a file in the person's own folder - "prefixed", its name starts with the Unix time,
// so two of one name are both kept - "user-files" lists that folder and deletes from it by name, and "/(0)/<user>/<name>" with the
// session fetches one ("user_file_url( )"). What the list and its search, count and pages show is "home_parse.js"'s.

// NOTE: How long a note that something was done stays, as People's.
const c_files_alert_ms = 6000;

// NOTE: Room for the request around a file - the node's "/post-limit" is for the whole of it.
const c_files_wrapping = 4096;

var g_files = null;
var g_files_query = "";
var g_files_page = 1;
var g_files_sort = c_files_sort_default;
var g_files_which = "";
var g_files_limit = 0;
var g_files_attached = { };
var g_files_uploading = false;
var g_files_alert_timer = null;

// NOTE: How many of the person's files of an upload's name and size are checked against it by their contents, at most - and the
// largest file hashed without the browser's own hashing (a page that isn't secure), where "sha2.min.js" would take too long.
const c_files_hash_most = 3;
const c_files_hash_slow_most = 8 * 1024 * 1024;

// NOTE: The pictures drawn from copies fetched with the session, by name - kept while the list is, let go with it.
var g_files_pictures = { };

function files_text( id, text )
{
   document.getElementById( id ).textContent = text;
}

function files_query( )
{
   return "access=" + ciyam.access + "&device=" + ciyam.device + "&session=" + ciyam.sessid;
}

function files_alert( text, is_error )
{
   var alert = document.getElementById( "files_alert" );

   alert.textContent = text;
   alert.classList.toggle( "is-error", !!is_error );
   alert.hidden = false;

   if( g_files_alert_timer !== null )
      window.clearTimeout( g_files_alert_timer );

   g_files_alert_timer = is_error ? null : window.setTimeout( function( ) { alert.hidden = true; }, c_files_alert_ms );
}

function files_let_pictures_go( )
{
   Object.keys( g_files_pictures ).forEach( function( name ) { URL.revokeObjectURL( g_files_pictures[ name ] ); } );

   g_files_pictures = { };
}

async function load_files( )
{
   var asked_for = ciyam.access;

   // NOTE: Asked once a sign in - the most the node takes in one request, so a file too big is said before it is sent.
   if( g_files_limit === 0 )
   {
      var limit = await request( function( done ) { return ciyam.fetch( ciyam.host_info + "/post-limit", "GET", done ); } );

      g_files_limit = Math.max( 0, Number( limit ) || 0 );
   }

   var response = await request( function( done )
   {
      return ciyam.fetch( ciyam.get_cws_url( ) + "/user-files?" + files_query( ) + "&format=text&options=details", "GET", done );
   } );

   // NOTE: Signed out, or in again as someone else, while it was asked - the answer is not theirs.
   if( ciyam.access !== asked_for )
      return;

   var problem = request_problem( response );
   var files = ( problem === "" ) ? parse_user_files( response, true ) : null;

   // NOTE: Which were sent in messages (2026-12-15) - not made private while they are, and deleting one is said to remove it there.
   var attached = ( files === null ) ? null : await request( function( done )
   {
      return ciyam.fetch( ciyam.get_cws_url( ) + "/user-files?" + files_query( ) + "&format=text&options=attached", "GET", done );
   } );

   if( ciyam.access !== asked_for )
      return;

   g_files_attached = ( attached === null ) ? { } : ( parse_attached_files( attached ) || { } );

   if( files === null )
      files_alert( "Your files couldn't be listed: " + ( problem || error_text( response ) ), true );

   files_let_pictures_go( );

   g_files = files || [ ];

   files_text( "files_note", ( g_files_limit > c_files_wrapping )
    ? "Up to " + bytes_text( g_files_limit - c_files_wrapping ) + " a file. Drop one on the list to upload it too."
    : "Drop a file on the list to upload it too." );

   render_files( );
}

function render_files( )
{
   var body = document.getElementById( "files_rows" );

   // NOTE: The rows drawn again - an open menu goes with its row.
   g_row_menu = null;

   body.replaceChildren( );

   var all = g_files || [ ];

   // NOTE: The choice of private or not offered only while there are both (as People's "Show inactive") - not left set without it.
   var both = all.some( function( file ) { return file.private; } ) && all.some( function( file ) { return !file.private; } );

   if( !both )
      g_files_which = "";

   var listed = list_sorted( files_filtered( all, g_files_which ), g_files_sort, c_files_sort_columns );
   var many = ( listed.length > c_files_page_size );
   var query = many ? g_files_query.trim( ) : "";
   var matched = files_matching( listed, query );
   var shown = people_page( matched.length, g_files_page, c_files_page_size );

   g_files_page = shown.page;

   document.getElementById( "files_tools" ).hidden = !many && !both;
   document.getElementById( "files_search" ).hidden = !many;
   document.getElementById( "files_which" ).hidden = !both;
   document.getElementById( "files_which" ).value = g_files_which;
   document.getElementById( "files_pager" ).hidden = ( shown.pages <= 1 );

   show_sort_headers( "files_table", g_files_sort );

   files_text( "files_used", ( g_files === null ) ? "…" : files_used_text( all ) );
   files_text( "files_count", files_count_text( listed.length, matched.length, query !== "", shown ) );
   files_text( "files_page", "Page " + shown.page + " of " + shown.pages );

   document.getElementById( "files_prev" ).disabled = ( shown.page <= 1 );
   document.getElementById( "files_next" ).disabled = ( shown.page >= shown.pages );

   files_text( "files_empty", ( g_files === null ) ? "Loading..." : ( ( all.length === 0 ) ? "No files yet - upload one to keep it on your node."
    : ( ( matched.length === 0 ) ? "No file matches that search." : "" ) ) );

   // NOTE: The table's heads only over rows (the UI review, 2026-12-03: drawn over nothing, under "No files yet").
   document.getElementById( "files_table" ).hidden = ( matched.length === 0 );

   matched.slice( shown.from, shown.to ).forEach( function( file ) { body.appendChild( file_row( file ) ); } );
}

function file_row( file )
{
   var row = document.getElementById( "tpl_file" ).content.firstElementChild.cloneNode( true );

   var mark = row.querySelector( ".account-file-mark" );
   var kind = /\.([a-z0-9]{1,5})$/i.exec( file.shown );

   mark.textContent = kind ? kind[ 1 ].toUpperCase( ) : "FILE";

   var label = short_file_name( file.shown );

   row.querySelector( ".account-name" ).textContent = label;

   if( label !== file.shown )
      row.querySelector( ".account-name" ).title = file.shown;
   row.querySelector( ".account-file-private" ).hidden = !file.private;

   var uses = g_files_attached[ file.name ] || 0;
   var sent = row.querySelector( ".account-file-sent" );

   sent.hidden = ( uses === 0 );
   sent.textContent = ( uses === 1 ) ? "In a message" : "In " + uses + " messages";
   row.querySelector( ".account-file-size" ).textContent = bytes_text( file.bytes );
   row.querySelector( ".account-file-when" ).textContent = ( file.time !== null ) ? unix_label( file.time ) : "–";

   var more = row.querySelector( ".account-more" );
   var download = row.querySelector( ".account-file-download" );
   var privacy = row.querySelector( ".account-file-privacy" );
   var remove = row.querySelector( ".account-file-delete" );

   more.setAttribute( "aria-label", "Actions for " + label );
   privacy.textContent = file.private ? "Make public" : "Make private";
   privacy.hidden = ( uses > 0 ) && !file.private;

   more.addEventListener( "click", function( ) { toggle_row_menu( row ); } );

   // NOTE: Each of the menu's items closes it first, as a person's do.
   download.addEventListener( "click", function( ) { close_row_menu( false ); download_file( file, more ); } );
   privacy.addEventListener( "click", function( ) { close_row_menu( false ); set_file_private( file, !file.private ); } );
   remove.addEventListener( "click", function( ) { close_row_menu( false ); delete_file( file ); } );

   if( file_is_picture( file.shown ) )
      draw_picture( file, mark );

   return row;
}

// NOTE: A picture drawn in its row from a copy fetched with the session - an "img" runs nothing in it. Never the node's address
// itself, which would carry the session in the page's history.
async function draw_picture( file, mark )
{
   var url = g_files_pictures[ file.name ];

   if( !url )
   {
      var blob = await fetch_file( file );

      if( ( blob === null ) || ( g_files === null ) )
         return;

      // NOTE: An SVG is drawn only as what it is - the node serves it as text (2026-11-28); the others' kinds a browser tells itself.
      if( /\.svg$/i.test( file.shown ) )
         blob = new Blob( [ blob ], { type: "image/svg+xml" } );

      url = g_files_pictures[ file.name ] || URL.createObjectURL( blob );

      g_files_pictures[ file.name ] = url;
   }

   var image = document.createElement( "img" );

   image.className = "account-file-picture";
   image.alt = "";
   image.src = url;

   mark.replaceChildren( image );
   mark.classList.add( "has-picture" );
}

// NOTE: A copy of the file, or null - not through "ciyam.js", whose answers are text; a plain read, so not one at a time either.
async function fetch_file( file )
{
   try
   {
      var response = await fetch( user_file_url( ciyam.host_info, ciyam.username || "admin", file.name, files_query( ) ) );

      return response.ok ? await response.blob( ) : null;
   }
   catch( e )
   {
      return null;
   }
}

// NOTE: Saved where the browser saves downloads, under the name it was uploaded with - never opened in a tab from the node's
// address, where a page could read what this one keeps.
async function download_file( file, button )
{
   button.disabled = true;

   var blob = await fetch_file( file );

   button.disabled = false;

   if( blob === null )
   {
      files_alert( short_file_name( file.shown ) + " couldn't be downloaded - it may have been deleted. Refresh the list and try again.", true );

      return;
   }

   var url = URL.createObjectURL( blob );
   var link = document.createElement( "a" );

   link.href = url;
   link.download = file.shown;

   document.body.appendChild( link );
   link.click( );
   link.remove( );

   window.setTimeout( function( ) { URL.revokeObjectURL( url ); }, 60000 );
}

// NOTE: A file moved into or out of the private folder (2026-11-29) - made public only once asked, as anyone signed in can then open
// it. Not one sent in a message (2026-12-15) - the node refuses, and the row does not offer it.
async function set_file_private( file, make_private )
{
   if( !make_private && !await ask_dialog( { title: "Make " + short_file_name( file.shown ) + " public?",
    text: "Anyone signed in to this node can then open it.", yes: "Make public" } ) )
      return;

   var asked_for = ciyam.access;

   var response = await request( function( done )
   {
      return ciyam.fetch( ciyam.get_cws_url( ) + "/user-files/" + encodeURIComponent( file.name ) + "?" + files_query( ) + "&format=text&options="
       + encodeURIComponent( "private=" + ( make_private ? "1" : "0" ) ), "PATCH", done );
   } );

   if( ciyam.access !== asked_for )
      return;

   if( request_problem( response ) !== "" )
      files_alert( short_file_name( file.shown ) + " wasn't changed: " + request_problem( response ), true );
   else
      files_alert( short_file_name( file.shown ) + ( make_private ? " is private - only you can open it." : " is public." ) );

   await load_files( );
}

// NOTE: By its whole name - the node decodes it (ISS-062, 2026-11-28).
async function delete_file( file )
{
   var uses = g_files_attached[ file.name ] || 0;
   var text = "It's removed from your node for good." + ( ( uses === 0 ) ? ""
    : " " + ( ( uses === 1 ) ? "The message it was sent in" : "The " + uses + " messages it was sent in" ) + " will say File removed." );

   if( !await ask_dialog( { title: "Delete " + short_file_name( file.shown ) + "?", text: text, yes: "Delete", danger: true } ) )
      return;

   var asked_for = ciyam.access;

   var response = await request( function( done )
   {
      return ciyam.fetch( ciyam.get_cws_url( ) + "/user-files/" + encodeURIComponent( file.name ) + "?" + files_query( ) + "&format=text",
       "DELETE", done );
   } );

   if( ciyam.access !== asked_for )
      return;

   if( request_problem( response ) !== "" )
      files_alert( short_file_name( file.shown ) + " wasn't deleted: " + request_problem( response ), true );
   else
      files_alert( short_file_name( file.shown ) + " is deleted." );

   await load_files( );
}

// NOTE: Each file chosen or dropped, one after another, its progress shown; the list read again once they are all sent.
async function upload_files( list )
{
   var files = Array.prototype.slice.call( list || [ ] );

   if( g_files_uploading || ( files.length === 0 ) )
      return;

   files_text( "files_error", "" );

   var limit = ( g_files_limit > c_files_wrapping ) ? g_files_limit - c_files_wrapping : 0;
   var as_private = document.getElementById( "files_private" ).checked;
   var problems = [ ];
   var sent = 0;
   var skipped = 0;

   g_files_uploading = true;

   document.getElementById( "files_upload" ).disabled = true;

   for( var i = 0; i < files.length; i++ )
   {
      var problem = upload_problem( files[ i ].size, limit );
      var choice = ( problem === "" ) ? await upload_choice( files[ i ] ) : null;

      if( ( choice !== null ) && ( choice.act === "skip" ) )
      {
         ++skipped;

         continue;
      }

      if( problem === "" )
      {
         files_text( "files_uploading_name", files[ i ].name + ( ( files.length > 1 ) ? " (" + ( i + 1 ) + " of " + files.length + ")" : "" ) );

         // NOTE: A replacement is kept as the one it replaces was - private or not - and that one goes once it is; one kept at a
         // name of its own (the profile picture) is written over at that name instead (found by review).
         var replacing = ( choice.act === "replace" );
         var in_place = replacing && !file_prefixed( choice.replaces );

         problem = await upload_file( files[ i ], replacing ? choice.replaces.private : as_private, in_place ? choice.replaces.shown : "" );

         if( ( problem === "" ) && replacing && !in_place && request_problem( await remove_user_file( choice.replaces.name ) ) !== "" )
            problems.push( files[ i ].name + ": uploaded, but the one it replaces wasn't removed - delete it from the list." );
      }

      if( problem === "" )
         ++sent;
      else
         problems.push( files[ i ].name + ": " + problem );
   }

   g_files_uploading = false;

   document.getElementById( "files_uploading" ).hidden = true;
   document.getElementById( "files_upload" ).disabled = false;

   files_text( "files_error", problems.join( " " ) );

   if( sent > 0 )
   {
      files_alert( ( ( sent === 1 ) ? "Uploaded." : sent + " files uploaded." ) + ( ( skipped > 0 ) ? " " + skipped + " skipped." : "" ) );

      await load_files( );
   }
   else if( skipped > 0 )
      files_alert( "Nothing uploaded." );
}

// NOTE: What to do with an upload whose name is already there (2026-11-29) - { act: "upload" }, { act: "skip" }, or { act: "replace",
// replaces } with the file it replaces. The same name and size is checked by its contents - the browser's hash of it against the
// node's ("node_file_hash( )"); where that can't be told, it is taken as a different file. A name not there is just uploaded.
async function upload_choice( file )
{
   var named = files_named( g_files, file.name );

   if( named.length === 0 )
      return { act: "upload" };

   var same = null;
   var sized = named.filter( function( each ) { return each.bytes === file.size; } );
   var mine = ( sized.length > 0 ) ? await local_file_hash( file ) : null;

   for( var i = 0; ( mine !== null ) && ( same === null ) && ( i < Math.min( sized.length, c_files_hash_most ) ); i++ )
   {
      if( await node_file_hash( sized[ i ] ) === mine )
         same = sized[ i ];
   }

   if( same !== null )
      return { act: ( await ask_dialog( upload_clash_dialog( file.name, true, unix_label( same.time ) ) ) === true ) ? "upload" : "skip" };

   var answer = await ask_dialog( upload_clash_dialog( file.name, false, unix_label( named[ 0 ].time ) ) );

   return ( answer === true ) ? { act: "replace", replaces: named[ 0 ] } : { act: ( answer === "other" ) ? "upload" : "skip" };
}

// NOTE: A file's SHA-256 as hex, or null - the browser's own where the page is secure (HTTPS, or localhost); elsewhere "sha2.min.js",
// for a file small enough to hash that way quickly ("c_files_hash_slow_most").
async function local_file_hash( file )
{
   try
   {
      if( window.crypto && window.crypto.subtle )
         return bytes_hex( await window.crypto.subtle.digest( "SHA-256", await file.arrayBuffer( ) ) );

      if( file.size > c_files_hash_slow_most )
         return null;

      var bytes = new Uint8Array( await file.arrayBuffer( ) );
      var text = "";

      for( var at = 0; at < bytes.length; at += 8192 )
         text += String.fromCharCode.apply( null, bytes.subarray( at, at + 8192 ) );

      return hex_sha256( text );
   }
   catch( e )
   {
      return null;
   }
}

// NOTE: The node's SHA-256 of one of the person's files ("user-files/<name>" with "hash"), or null.
async function node_file_hash( file )
{
   var reply = await request( function( done )
   {
      return ciyam.fetch( ciyam.get_cws_url( ) + "/user-files/" + encodeURIComponent( file.name ) + "?" + files_query( ) + "&format=text&options=hash",
       "GET", done );
   } );

   var hash = String( reply || "" ).trim( ).toLowerCase( );

   return /^[0-9a-f]{64}$/.test( hash ) ? hash : null;
}

// NOTE: One of the person's files deleted, asking nothing - the node's answer.
function remove_user_file( name )
{
   return request( function( done )
   {
      return ciyam.fetch( ciyam.get_cws_url( ) + "/user-files/" + encodeURIComponent( name ) + "?" + files_query( ) + "&format=text", "DELETE", done );
   } );
}

// NOTE: One file sent, resolving "" once the node has kept it in the person's folder, or why not. With a session the node answers
// where it put it - without one (an expired session) it keeps only a hash, and the answer says so.
function upload_file( file, as_private, exact_name )
{
   return new Promise( function( resolve )
   {
      var bar = document.getElementById( "files_uploading_bar" );

      bar.value = 0;

      document.getElementById( "files_uploading" ).hidden = false;

      var form = new FormData( );

      form.append( "file", file, file.name );

      var sending = new XMLHttpRequest( );

      // NOTE: "as_private" - kept where only its owner can open it (2026-11-29).
      // NOTE: "exact_name" - kept at that name ("override"), over the one there; otherwise with when it was uploaded before its name.
      sending.open( "POST", ciyam.get_upload_url( ) + "?" + files_query( ) + ( exact_name ? "&override=" + encodeURIComponent( exact_name ) : "&prefixed=1" )
       + ( as_private ? "&private=1" : "" ) );

      sending.upload.addEventListener( "progress", function( event )
      {
         if( event.lengthComputable && ( event.total > 0 ) )
            bar.value = event.loaded / event.total;
      } );

      sending.addEventListener( "load", function( )
      {
         if( sending.status !== 200 )
            resolve( "the node refused it (" + sending.status + ")." );
         else if( String( sending.responseText ).indexOf( "/.user_files/" ) < 0 )
            resolve( "the node didn't keep it - sign in again and try once more." );
         else
            resolve( "" );
      } );

      sending.addEventListener( "error", function( ) { resolve( "it didn't reach the node - check the connection and try again." ); } );

      sending.send( form );
   } );
}

function do_files_page( step )
{
   g_files_page += step;

   render_files( );

   var table = document.querySelector( "#files_section .account-table-wrap" );

   if( table.getBoundingClientRect( ).top < 0 )
      table.scrollIntoView( { block: "start" } );
}

function install_files( )
{
   var input = document.getElementById( "files_input" );
   var drop = document.getElementById( "files_drop" );

   input.multiple = true;

   document.getElementById( "files_upload" ).addEventListener( "click", function( ) { input.click( ); } );

   input.addEventListener( "change", function( )
   {
      var chosen = input.files;

      upload_files( chosen ).then( function( ) { input.value = ""; } );
   } );

   var search = document.getElementById( "files_search" );

   search.addEventListener( "input", function( )
   {
      g_files_query = search.value;
      g_files_page = 1;

      render_files( );
   } );

   // NOTE: Escape clears it, as People's does.
   search.addEventListener( "keydown", function( event )
   {
      if( ( event.key === "Escape" ) && ( search.value !== "" ) )
      {
         event.preventDefault( );

         search.value = "";
         g_files_query = "";
         g_files_page = 1;

         render_files( );
      }
   } );

   document.getElementById( "files_which" ).addEventListener( "change", function( event )
   {
      g_files_which = event.target.value;
      g_files_page = 1;

      render_files( );
   } );

   install_sort_headers( "files_table", c_files_sort_first_descending, function( ) { return g_files_sort; },
    function( sort ) { g_files_sort = sort; g_files_page = 1; render_files( ); } );

   document.getElementById( "files_prev" ).addEventListener( "click", function( ) { do_files_page( -1 ); } );
   document.getElementById( "files_next" ).addEventListener( "click", function( ) { do_files_page( 1 ); } );

   // NOTE: Files dropped on the list are uploaded as if chosen.
   drop.addEventListener( "dragover", function( event )
   {
      if( event.dataTransfer && ( Array.prototype.indexOf.call( event.dataTransfer.types, "Files" ) >= 0 ) )
      {
         event.preventDefault( );

         drop.classList.add( "is-dropping" );
      }
   } );

   drop.addEventListener( "dragleave", function( ) { drop.classList.remove( "is-dropping" ); } );

   drop.addEventListener( "drop", function( event )
   {
      event.preventDefault( );

      drop.classList.remove( "is-dropping" );

      upload_files( event.dataTransfer && event.dataTransfer.files );
   } );
}

// NOTE: What Your files holds is not left for whoever signs in next in this tab.
function forget_files( )
{
   files_let_pictures_go( );

   g_files = null;
   g_files_query = "";
   g_files_page = 1;
   g_files_sort = c_files_sort_default;
   g_files_which = "";
   g_files_limit = 0;
   g_files_attached = { };

   // NOTE: Nor the Private tick (found by review).
   document.getElementById( "files_private" ).checked = false;

   document.getElementById( "files_search" ).value = "";
   document.getElementById( "files_rows" ).replaceChildren( );
   document.getElementById( "files_alert" ).hidden = true;

   files_text( "files_error", "" );
   files_text( "files_empty", "Loading..." );
}
