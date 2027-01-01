// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: Pure parsing and derivation for the chat client. Nothing here touches the DOM
// or the network, so the whole module can be exercised from Node.js by the regression
// suite. Keep it that way - anything needing a document belongs in "chat.js".

const c_entrance_room = "0000000";

const c_unique_length = 13;

const c_error_prefix = "Error: ";

const c_no_new_messages = "(no new messages)";

const c_kind_chat = "chat";
const c_kind_room = "room";
const c_kind_none = "none";
const c_kind_system = "system";

const c_edited_marker = "*";

const c_private_marker = "!";

// NOTE: Pinned messages (2026-10-14) - the sender with "!" in front; at most eight in a room.
const c_pinned_marker = "!";
const c_most_pinned = 8;

// NOTE: Who may post in a room, and the markers used to signal it in the entrance listing.
const c_posts_any = "any";
const c_posts_own = "own";
const c_posts_none = "none";

// NOTE: Reactions only (2026-10-31: "REACT" - how a poll would be opened): nothing posted but reactions, and those not by
// the owner - "?" after the total.
const c_posts_react = "react";

const c_posts_own_marker = "!";
const c_posts_none_marker = "~";
const c_posts_react_marker = "?";
const c_room_closes_marker = "@";
const c_room_expiry_marker = "^";

const c_room_open = "open";
const c_room_closing = "closing";
const c_room_closed = "closed";

const c_room_closing_seconds = 3600;

// NOTE: Room 0000001 - the server's RESERVED_ROOM, named "Admin" (until 2026-10-11 "Administration", and here the "starting
// room"): invitations and admin's messages; only admin sees it as a room. The server's STARTING_ROOM is now General, 0000002,
// which everyone joins - an ordinary room to the client.
const c_reserved_room = "0000001";
const c_starting_room = "0000002";

const c_num_sender_colours = 6;

// NOTE: The verbs the server can place after a ":" in a system message.
const c_system_verbs = [ "joined", "create", "invite", "rename", "issued" ];

function is_error_response( response )
{
   return ( typeof response === "string" ) && ( response.indexOf( c_error_prefix ) === 0 );
}

function error_text( response )
{
   if( !is_error_response( response ) )
      return "";

   return response.substring( c_error_prefix.length );
}

// NOTE: The member list is the first line of every fetch, in the form
// "<name>+<sessions>" separated by spaces. A count of zero is a member
// who is known to the room but has no live session.
function parse_members( line )
{
   var members = [ ];

   if( !line )
      return members;

   var entries = line.split( " " );

   for( var i = 0; i < entries.length; i++ )
   {
      var entry = entries[ i ];

      if( entry === "" )
         continue;

      var pos = entry.lastIndexOf( "+" );

      if( pos <= 0 )
         continue;

      var name = entry.substring( 0, pos );

      // NOTE: With "extra=ENHANCED" (2026-12-21) - "ENTIRE" with "*<hex>" at the end for a member with a display name.
      var star = entry.indexOf( "*", pos );
      var display = ( star > 0 ) ? display_from_hex( entry.substring( star + 1 ) ) : "";

      if( star > 0 )
         entry = entry.substring( 0, star );

      var count = parseInt( entry.substring( pos + 1 ), 10 );

      if( isNaN( count ) )
         count = 0;

      var member = { name: name, sessions: count, online: ( count > 0 ) };

      if( display !== "" )
         member.display = display;

      // NOTE: A "!" after the count while they are typing in the room (2026-12-14) - in a read asked with "extra=ENTIRE".
      if( /^\d+!/.test( entry.substring( pos + 1 ) ) )
         member.typing = true;

      // NOTE: With "extra=TIME" the count is followed by ".<unique>" - the last message this
      // user's reads have returned, so everything up to and including it has reached them.
      // With "extra=ENTIRE" (2026-11-11) that is followed by "#<keyid>" - the first eight
      // hex digits of the SHA-256 of "room_key:" and the room key they last read with - or is
      // ".#<keyid>" alone when there is no read point yet.
      var dot = entry.indexOf( ".", pos );

      if( dot > 0 )
      {
         var read = entry.substring( dot + 1 );
         var hash = read.indexOf( "#" );

         if( hash >= 0 )
         {
            var key_id = read.substring( hash + 1 ).toLowerCase( );

            if( /^[0-9a-f]{8}$/.test( key_id ) )
               member.key_id = key_id;

            read = read.substring( 0, hash );
         }

         if( /^\d+$/.test( read ) )
            member.read = read;
      }

      members.push( member );
   }

   return members;
}

// NOTE: The members of a read's answer, for who is typing ("typing_text( )") - null for an error or none, so what was known is kept.
// Only a read asked with "extra=ENTIRE" marks them: a post's answer, or a reaction's, says nothing of it (2026-12-14).
function typing_members( response )
{
   if( !response || is_error_response( response ) )
      return null;

   return parse_members( response.split( "\n", 1 )[ 0 ] );
}

// NOTE: Who else is typing in the room, from its members (2026-12-14) - "" when nobody is.
function typing_text( members, me )
{
   var names = ( members || [ ] ).filter( function( member ) { return member.typing && ( member.name !== me ); } )
    .map( function( member ) { return member.display || member.name; } );

   if( names.length === 0 )
      return "";

   if( names.length === 1 )
      return names[ 0 ] + " is typing…";

   if( names.length > 3 )
      return "Several people are typing…";

   return names.slice( 0, -1 ).join( ", " ) + " and " + names[ names.length - 1 ] + " are typing…";
}

// NOTE: The node is told again while the box has words, at most this often - it lets go of one not told again within six seconds.
const c_typing_every_ms = 4000;

// NOTE: Whether to tell the node now, as the message box changes (2026-12-14) - "POST" while it has words and the last was at least
// "c_typing_every_ms" ago, "DELETE" once it is emptied after one, else "". "sent_at" - when it was last told, 0 once taken back.
function typing_signal( text, sent_at, now )
{
   if( ( text || "" ).trim( ) !== "" )
      return ( now - sent_at >= c_typing_every_ms ) ? "POST" : "";

   return ( sent_at > 0 ) ? "DELETE" : "";
}

// NOTE: A ":rename" carries both names in single quotes, a ":create" and an
// ":invite" carry "<room>-<token> <name>", and an ":issued" carries its detail
// inside parentheses. Anything unrecognised is returned with just its verb so
// that the caller can still render the raw text.
function parse_system_event( text )
{
   var event = { verb: "", detail: text };

   if( !text || ( text.charAt( 0 ) !== ":" ) )
      return event;

   var body = text.substring( 1 );

   var pos = body.indexOf( " " );

   if( pos < 0 )
   {
      event.verb = body;
      event.detail = "";

      return event;
   }

   event.verb = body.substring( 0, pos );
   event.detail = body.substring( pos + 1 );

   if( ( event.verb === "create" ) || ( event.verb === "invite" ) )
   {
      var rest = event.detail;

      // NOTE: An invitation reads ":invite room <room>-<token> <name>" - the "room"
      // keyword was added server side and is not part of the target.
      if( ( event.verb === "invite" ) && ( rest.indexOf( "room " ) === 0 ) )
         rest = rest.substring( 5 );

      var spos = rest.indexOf( " " );

      var target = ( spos < 0 ) ? rest : rest.substring( 0, spos );

      event.name = ( spos < 0 ) ? "" : rest.substring( spos + 1 );

      var tpos = target.indexOf( "-" );

      if( tpos > 0 )
      {
         event.room = target.substring( 0, tpos );
         event.token = target.substring( tpos + 1 );
      }
      else
         event.room = target;
   }
   // NOTE: Once an invitation is joined or declined the server rewrites it as ":ignore (invite
   // for <room> was processed)", and a decline also posts ":reject (invite for <room> was
   // rejected)" - 2026-09-26. Both keep the room number, so it is picked out here.
   else if( ( event.verb === "ignore" ) || ( event.verb === "reject" ) )
   {
      var about = event.detail.match( /invite for (\d{7})/ );

      if( about )
         event.room = about[ 1 ];
   }
   // NOTE: ":assign" carries the same "'old' to 'new'" shape as ":rename" - it reports a
   // change of room ownership. Both are parsed here so the notice can name the two sides.
   else if( ( event.verb === "rename" ) || ( event.verb === "assign" ) )
   {
      var quoted = event.detail.match( /'([^']*)'\s+to\s+'([^']*)'/ );

      if( quoted )
      {
         event.from_name = quoted[ 1 ];
         event.to_name = quoted[ 2 ];
      }
   }
   else if( event.verb === "issued" )
   {
      var inner = event.detail.match( /^\(([^)]*)\)/ );

      if( inner )
      {
         var info = inner[ 1 ];

         var parts = info.match( /^(\S+)(?:\s+for\s+(\S+))?\s+sent to\s+(.*)$/ );

         if( parts )
         {
            event.issued_kind = parts[ 1 ];
            event.room = parts[ 2 ] || "";
            event.recipients = parts[ 3 ].split( "," ).map( function( s ) { return s.trim( ); } );
         }
      }
   }

   return event;
}

// NOTE: The server's three-character prefixes (2026-11-05, "prefixes.cin"): after the "_" the server takes off, a message's kind - " "
// ordinary, "!" private, ":" system, "?" a prompt, "/" reserved - and then " ", or "X" when it is encrypted, where there was the
// kind alone before. Read back to that one character, an encrypted message's text starting "X\r" as the chat seals it
// ("chat_seal_with( )", the server taking the "X\r" off as it is posted), so nothing after the reading changes. A prompt is read
// as ordinary. A room listing ("#<room> ...") has no second character, and anything else is left as it came. A file's message ("@",
// 2026-12-16) is read back as one was kept before - ordinary, "F\r" before its stored name, "X\rF\r" when sealed ("attachment_of( )").
function unprefixed_remainder( remainder )
{
   var value = String( remainder || "" );
   var kind = value.charAt( 0 );
   var flag = value.charAt( 1 );

   if( ( value.length < 2 ) || ( " !:?/@".indexOf( kind ) < 0 ) || ( ( flag !== " " ) && ( flag !== "X" ) ) )
      return value;

   if( kind === "@" )
      return " " + ( ( flag === "X" ) ? "X\r" : "" ) + c_attachment_prefix + "\r" + value.substring( 2 );

   if( ( kind === "?" ) || ( kind === "/" ) )
      kind = " ";

   return kind + ( ( flag === "X" ) ? "X\r" : "" ) + value.substring( 2 );
}

// NOTE: A sender "_<sender>_<other>_" (2026-11-06 - a private message posted "for=~<other>") as { sender, other }, or null.
// No username has an underscore ("c_username_pattern"), so the two cannot be mistaken.
const c_paired_sender = /^_([a-z][-a-z0-9]*)_([a-z][-a-z0-9]*)_$/;

function paired_sender( sender )
{
   var match = c_paired_sender.exec( String( sender || "" ) );

   return match ? { sender: match[ 1 ], other: match[ 2 ] } : null;
}

// NOTE: The "for" of a private message to "person" alone that the node names as between the two ("_<sender>_<person>_") - the
// sender sent a copy, and only they may delete it.
const c_paired_marker = "~";

function paired_for( person )
{
   return c_paired_marker + person;
}

// NOTE: Every non-member line is "<unique> <sender> <remainder>". The first
// character of the remainder says what kind of line it is - a space for
// ordinary chat (the stripped "_" marker), "!" for a private message
// (2026-09-27 - before then a private message had a space too), a colon for a
// system event and a hash for an entrance room listing.
function parse_message_line( line )
{
   if( !line )
      return null;

   var pos = line.indexOf( " " );

   if( pos < 0 )
      return null;

   var unique = line.substring( 0, pos );

   var rest = line.substring( pos + 1 );

   if( rest === c_no_new_messages )
      return { kind: c_kind_none, unique: unique };

   pos = rest.indexOf( " " );

   if( pos < 0 )
      return null;

   var sender = rest.substring( 0, pos );

   var remainder = rest.substring( pos + 1 );

   // NOTE: Pinned (2026-10-14) - "!" before the sender, and "*" after it as well when it was edited too ("!name*").
   var pinned = false;

   if( sender.charAt( 0 ) === c_pinned_marker )
   {
      pinned = true;
      sender = sender.substring( 1 );
   }

   var edited = false;

   if( sender.slice( -1 ) === c_edited_marker )
   {
      edited = true;
      sender = sender.substring( 0, sender.length - 1 );
   }

   // NOTE: Between two, as a direct message is, in the room (2026-11-06: posted "for=~<other>") - a room key's note or its
   // receipt, the sender "_<sender>_<other>_": both kept, as the two's secret opens it.
   var pair = paired_sender( sender );

   if( pair )
      sender = pair.sender;

   // NOTE: Reactions after a tab - a tab in the text comes as "\t", so one as it is can only be theirs (2026-10-29);
   // then the text's escapes undone ("unescape_message_text( )").
   var tab = remainder.indexOf( "\t" );

   var reactions = ( tab < 0 ) ? null : parse_reactions( remainder.substring( tab + 1 ) );

   remainder = unprefixed_remainder( unescape_message_text( ( tab < 0 ) ? remainder : remainder.substring( 0, tab ) ) );

   var first = remainder.charAt( 0 );

   if( first === "#" )
      return parse_room_entry( unique, sender, remainder );

   if( first === ":" )
   {
      var event = parse_system_event( remainder );

      return {
         kind: c_kind_system,
         unique: unique,
         sender: sender,
         edited: edited,
         text: remainder,
         event: event
      };
   }

   // NOTE: A leading space is the placeholder left by the stripped "_" prefix
   // and is not part of what the user typed; "!" is the same place, marking it private.
   // NOTE: Edits included. Until 2026-09-28 the server marked every edit private (ISS-026) and
   // the mark was ignored on an edit; an edit now keeps the original's prefix, so it is true.
   var is_private = ( first === c_private_marker );

   var text = ( ( first === " " ) || is_private ) ? remainder.substring( 1 ) : remainder;

   var entry = {
      kind: c_kind_chat,
      unique: unique,
      sender: sender,
      edited: edited,
      private: is_private,
      text: text
   };

   // NOTE: Only when pinned, or with reactions, so every other message reads as it always has.
   if( pinned )
      entry.pinned = true;

   if( reactions )
      entry.reactions = reactions;

   if( pair )
      entry.pair = pair.other;

   // NOTE: Only spaces - deleted (2026-10-15): there is no deleting yet, so a message is edited to spaces, which the
   // node takes (a new one of only spaces it refuses).
   if( entry.text.trim( ) === "" )
      entry.deleted = true;

   return entry;
}

// NOTE: An entrance room line is "<unique> <owner> #<room> <new>/<total> <name>".
function parse_room_entry( unique, owner, remainder )
{
   var entry = { kind: c_kind_room, unique: unique, owner: owner };

   var parts = remainder.split( " " );

   entry.room = parts[ 0 ].substring( 1 );

   entry.unread = 0;
   entry.total = 0;

   // NOTE: Posting restrictions are signalled by a suffix on the total - "!" when only
   // the owner may post and "~" when the room is locked. Absent means anyone may post.
   entry.posts = c_posts_any;

   if( parts.length > 1 )
   {
      var counts = parts[ 1 ].split( "/" );

      entry.unread = parseInt( counts[ 0 ], 10 ) || 0;

      var total = ( counts.length > 1 ) ? counts[ 1 ] : "";

      // NOTE: A room whose messages expire has "^<seconds>" last of all (2026-12-14): "0/5^3600", "3/5!@1793341887^86400".
      // Pinned messages never expire; the rest older than that are left out of a read.
      var caret = total.indexOf( c_room_expiry_marker );

      if( caret >= 0 )
      {
         var expiry = parseInt( total.substring( caret + 1 ), 10 );

         if( !isNaN( expiry ) && ( expiry > 0 ) )
            entry.expiry = expiry;

         total = total.substring( 0, caret );
      }

      // NOTE: A room with a close time has "@<unix seconds>" after the total and its marker (2026-10-30):
      // "0/5@1793341887", "3/5!@1793341887".
      var at = total.indexOf( c_room_closes_marker );

      if( at >= 0 )
      {
         var closes = parseInt( total.substring( at + 1 ), 10 );

         if( !isNaN( closes ) )
            entry.closes = closes;

         total = total.substring( 0, at );
      }

      var suffix = total.slice( -1 );

      if( suffix === c_posts_own_marker )
         entry.posts = c_posts_own;
      else if( suffix === c_posts_none_marker )
         entry.posts = c_posts_none;
      else if( suffix === c_posts_react_marker )
         entry.posts = c_posts_react;

      entry.total = parseInt( total, 10 ) || 0;
   }

   entry.locked = ( entry.posts === c_posts_none );

   entry.name = ( parts.length > 2 ) ? parts.slice( 2 ).join( " " ) : "";

   return entry;
}

// NOTE: Splits a complete "format=text" fetch into its member list and its
// rows. The caller does not need to know whether it asked for the entrance
// room - the row kinds say what came back.
// NOTE: How the server carries a message's backslashes and line breaks:
//
//   on the way in   "\" escapes the next character and is dropped: "a\b" is stored "ab",
//                   and "\\" is stored as one "\" (verified against the container, 2026-09-26)
//   on the way out  one line a message, its text escaped - see "unescape_message_text( )"
//
// So a backslash the user typed is doubled before sending, and on receipt the escapes undone.
//
// A ";" too (found 2026-10-15): the server splits a request's options on it, so "a; b" was
// stored as "a" - every message with a semicolon was cut short there. After a backslash it is
// kept as typed ("semicolon_probe.js").
// A carriage return never goes: a line break goes as "\n" alone, as a CR at a message's start marks its kind
// (2026-10-20 - "message_prefix( )"). Browsers already give a text box's breaks as "\n"; this makes it certain.
function escape_message_text( text )
{
   return String( text || "" ).replace( /\r\n?/g, "\n" ).replace( /[\\;]/g, "\\$&" );
}

// NOTE: A message's kind from its start - a letter and a carriage return (2026-10-20): "X\r" an X25519 encrypted message.
// A CR has no other use in a message, so more letters can follow. "" for an ordinary message.
function message_prefix( text )
{
   var m = /^([A-Za-z])\r/.exec( String( text || "" ) );

   return m ? m[ 1 ] : "";
}

// NOTE: An encrypted message as a QR code (2026-10-30: one that cannot be read here, for the offline device - where it may
// be). Its bytes - salt, ciphertext, HMAC - as Base45 (RFC 9285: two bytes as three of the 45 characters a QR code's
// alphanumeric mode takes, so it holds about as much as raw bytes would, and reads back exactly - tried 2026-10-21, where raw
// bytes never did), after "X:" so it is known for what it is. Read back to the message as kept, for the reverse.
const c_base45_alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
const c_sealed_qr_prefix = "X:";
const c_sealed_salt_bytes = 16;
const c_sealed_hmac_bytes = 16;

function base45_encode( bytes )
{
   var out = "";

   for( var i = 0; i < bytes.length; i += 2 )
   {
      if( i + 1 < bytes.length )
      {
         var n = ( bytes[ i ] * 256 ) + bytes[ i + 1 ];

         out += c_base45_alphabet[ n % 45 ] + c_base45_alphabet[ Math.floor( n / 45 ) % 45 ] + c_base45_alphabet[ Math.floor( n / 2025 ) ];
      }
      else
         out += c_base45_alphabet[ bytes[ i ] % 45 ] + c_base45_alphabet[ Math.floor( bytes[ i ] / 45 ) ];
   }

   return out;
}

// NOTE: The bytes, or null for anything that is not Base45 - a character outside it, a lone one at the end, or a value too big.
function base45_decode( text )
{
   var value = String( text || "" );
   var bytes = [ ];

   if( ( value.length % 3 ) === 1 )
      return null;

   for( var i = 0; i < value.length; i += 3 )
   {
      var digits = value.substring( i, i + 3 ).split( "" ).map( function( c ) { return c_base45_alphabet.indexOf( c ); } );

      if( digits.some( function( d ) { return d < 0; } ) )
         return null;

      var n = digits[ 0 ] + ( digits[ 1 ] * 45 ) + ( ( digits.length > 2 ) ? digits[ 2 ] * 2025 : 0 );

      if( digits.length > 2 )
      {
         if( n > 65535 )
            return null;

         bytes.push( Math.floor( n / 256 ), n % 256 );
      }
      else
      {
         if( n > 255 )
            return null;

         bytes.push( n );
      }
   }

   return bytes;
}

function hex_bytes( hex )
{
   var bytes = [ ];

   for( var i = 0; i < hex.length; i += 2 )
      bytes.push( parseInt( hex.substring( i, i + 2 ), 16 ) );

   return bytes;
}

function bytes_hex( bytes )
{
   return bytes.map( function( b ) { return ( b < 16 ? "0" : "" ) + b.toString( 16 ); } ).join( "" );
}

// NOTE: An encrypted message, as kept ("X", CR, salt, CR, ciphertext, CR, HMAC), as a QR code's text - "" for anything else.
function sealed_qr_text( sealed )
{
   var parts = String( sealed || "" ).split( "\r" );

   if( ( parts.length !== 4 ) || ( parts[ 0 ] !== "X" ) || !/^[0-9a-f]{32}$/.test( parts[ 1 ] ) || !/^([0-9a-f]{2})+$/.test( parts[ 2 ] )
    || !/^[0-9a-f]{32}$/.test( parts[ 3 ] ) )
      return "";

   return c_sealed_qr_prefix + base45_encode( hex_bytes( parts[ 1 ] + parts[ 2 ] + parts[ 3 ] ) );
}

// NOTE: A QR code's text back to the encrypted message, as kept - "" for anything else.
function sealed_from_qr( text )
{
   var value = String( text || "" ).trim( );

   if( value.indexOf( c_sealed_qr_prefix ) !== 0 )
      return "";

   var bytes = base45_decode( value.substring( c_sealed_qr_prefix.length ) );

   if( ( bytes === null ) || ( bytes.length <= c_sealed_salt_bytes + c_sealed_hmac_bytes ) )
      return "";

   var hex = bytes_hex( bytes );
   var salt = hex.substring( 0, c_sealed_salt_bytes * 2 );
   var hmac = hex.substring( hex.length - ( c_sealed_hmac_bytes * 2 ) );

   return "X\r" + salt + "\r" + hex.substring( salt.length, hex.length - hmac.length ) + "\r" + hmac;
}

// NOTE: A QR code scanned in to be posted (2026-11-01: one made on the offline device) - { sealed } the encrypted message as
// kept, or { problem } to say.
function scanned_message( text )
{
   var sealed = sealed_from_qr( text );

   if( sealed === "" )
      return { problem: "That QR code isn't an encrypted message." };

   if( message_bytes( sealed ) > c_max_message_bytes )
      return { problem: "That encrypted message is too long to post - at most " + c_max_message_bytes + " bytes." };

   return { sealed: sealed };
}

// NOTE: What is shown for a message the chat cannot read - an encrypted one, until it can decrypt, and later one whose key it
// does not have; "" for one it can.
function message_unreadable_label( text )
{
   var prefix = message_prefix( text );

   if( ( prefix === "" ) || ( ( prefix === c_attachment_prefix ) && ( attachment_of( text ) !== null ) ) )
      return "";

   return ( prefix === "X" ) ? "Encrypted message - this chat cannot read it yet" : "A message of a kind this chat cannot show yet";
}

// NOTE: A message's words for the places that show plain text - the pinned line, Home - or what is shown for one it cannot read.
// Without what it replies to, and a room key cut short (2026-12-31).
function message_plain_text( text )
{
   var attachment = attachment_of( text );

   if( ( attachment !== null ) && ( attachment.sealed === "" ) )
      return attachment_line( attachment );

   return message_unreadable_label( text ) || strip_format( room_key_masked( reply_words( text ) ) );
}

// ---- Replies (2026-12-31) - a message in answer to another starts with ">", the other's time stamp (its thirteen digits) and a space,
// then its words: ordinary text to the node, and inside what is encrypted. What it answers is drawn from the reader's own copy of it,
// so nobody is shown a private message they weren't sent. With a file and no words nothing follows the stamp.
const c_reply_marker = ">";
const c_reply_pattern = /^>([0-9]{13})(?: ([\s\S]*))?$/;

// NOTE: As { unique, words }, or null for a message that isn't a reply.
function reply_of( text )
{
   var found = c_reply_pattern.exec( String( text || "" ) );

   return found ? { unique: found[ 1 ], words: found[ 2 ] || "" } : null;
}

function reply_words( text )
{
   var reply = reply_of( text );

   return ( reply === null ) ? String( text || "" ) : reply.words;
}

// NOTE: The words as they are sent - "unique" the message they answer, or "" for none: words typed that would read as a reply then (an
// ISBN after a ">", say) have a space put after the ">", so they stay as they are.
function reply_text( unique, words )
{
   if( !unique )
      return ( reply_of( words ) !== null ) ? c_reply_marker + " " + words.substring( 1 ) : String( words || "" );

   return c_reply_marker + unique + ( words ? " " + words : "" );
}

// NOTE: Not a deleted one, a system line, a key's note between two, nor one of a kind that can't be read here - an encrypted one once
// it is open ("chat_offer_sealed_actions( )").
function can_reply( entry )
{
   return !!entry && ( entry.kind === c_kind_chat ) && !entry.deleted && !entry.pair && !!entry.unique
    && ( ( message_unreadable_label( entry.text ) === "" ) || ( message_prefix( entry.text ) === "X" ) );
}

// NOTE: Who a reply to a private message is for - whoever it was to, or whoever sent it. The node doesn't tell its reader who else it
// was to, so only the sender. None for one to everyone.
function reply_people( sender, is_private, recipients, me )
{
   if( !is_private )
      return [ ];

   return ( ( sender === me ) ? ( recipients || [ ] ) : [ sender ] ).filter( function( name ) { return name && ( name !== me ); } );
}

// NOTE: What a reply shows of the message it answers, on one line - a poll by its question, a call only as one. "opened" is an
// encrypted one's words as opened here, or null.
const c_reply_most_shown = 200;

function reply_line( text, opened )
{
   var words = text;

   if( ( message_prefix( text ) === "X" ) && ( typeof opened === "string" ) )
   {
      var details = ( attachment_of( text ) !== null ) ? attachment_details( opened ) : null;

      if( details !== null )
         return attachment_line( details ).replace( /\s+/g, " " ).substring( 0, c_reply_most_shown );

      words = opened;
   }

   if( is_call_message( words ) || is_group_call_message( words ) )
      return "A call";

   var poll = parse_poll( words );

   return ( ( poll !== null ) ? c_poll_marker + " " + poll.question : message_plain_text( words ) ).replace( /\s+/g, " " ).trim( )
    .substring( 0, c_reply_most_shown );
}

// NOTE: A message's words split at its web addresses (2026-09-28; the rules in "Room Joining and Links" in the vault) -
// pieces of "{ text, url }", "url" being "" for words. Only "http" and "https", and only as "URL" reads them; a full stop, comma
// or quote after one is not part of it, nor a closing bracket without its opening one (Wikipedia's "..._(x)" keeps its own). One
// with a name before its host ("https://bank.example@other.example") stays words, as it reads as somewhere it is not. It is
// shown as typed, but where its host is not as typed - a look-alike international name, a "%" in it - or it has an invisible
// character (a right to left mark, say), as "URL" has it: the name in its "xn--" form, and the rest encoded.
const c_link_after = ".,;:!?'\"*’”»…";
const c_link_closers = { ")": "(", "]": "[", "}": "{" };

function link_length( candidate )
{
   var end = candidate.length;

   while( end > 0 )
   {
      var c = candidate.charAt( end - 1 );
      var part = candidate.substring( 0, end );

      if( ( c_link_after.indexOf( c ) < 0 ) && ( !c_link_closers.hasOwnProperty( c )
       || ( part.split( c_link_closers[ c ] ).length >= part.split( c ).length ) ) )
         break;

      --end;
   }

   return end;
}

function link_url( candidate )
{
   var url = null;

   try
   {
      url = new URL( candidate );
   }
   catch( e )
   {
      return null;
   }

   if( ( ( url.protocol !== "http:" ) && ( url.protocol !== "https:" ) ) || ( url.hostname === "" )
    || ( url.username !== "" ) || ( url.password !== "" ) )
      return null;

   return url;
}

function message_links( text )
{
   var value = String( text || "" );
   var pattern = /https?:\/\/[^\s<>"]+/gi;
   var pieces = [ ];
   var from = 0;
   var found = null;

   while( ( found = pattern.exec( value ) ) !== null )
   {
      // NOTE: Not the end of a longer word ("xhttp://").
      if( ( found.index > 0 ) && /[a-z0-9]/i.test( value.charAt( found.index - 1 ) ) )
         continue;

      var candidate = found[ 0 ].substring( 0, link_length( found[ 0 ] ) );
      var url = link_url( candidate );

      if( url === null )
         continue;

      var typed_host = candidate.substring( candidate.indexOf( "://" ) + 3 ).split( /[\/?#]/ )[ 0 ].toLowerCase( );

      if( found.index > from )
         pieces.push( { text: value.substring( from, found.index ), url: "" } );

      pieces.push( { text: ( ( typed_host === url.host ) && !/\p{Cf}/u.test( candidate ) ) ? candidate : url.href, url: url.href } );

      from = found.index + candidate.length;
      pattern.lastIndex = from;
   }

   if( from < value.length )
      pieces.push( { text: value.substring( from ), url: "" } );

   return pieces;
}

// NOTE: Whether a message is marked as not encrypted - a warning sign before it, as "irc.cin" marks one (2026-10-26: as
// nearly every message should be encrypted, only those that aren't are marked, as Element does). Only where it could have been -
// "keyed", a room with a key here, or a direct message with one for the other person: a room with none says so once, under its
// name (2026-10-28: a sign before every message was clutter). Not in the entrance room, nor a message of only spaces; an
// encrypted one ("X\r") or one of another kind is never marked.
function is_unencrypted_message( text, room, keyed )
{
   var value = String( text || "" );

   if( !keyed || ( message_prefix( value ) !== "" ) || is_entrance_room( room ) )
      return false;

   return value.trim( ) !== "";
}

// NOTE: Whether the message box keeps the focus once a message is sent - so a follow-up can be typed
// straight away, on a computer. On a phone the focus keeps the on-screen keyboard up, over half the
// screen and the message just sent (2026-10-07), so there it lets go. "coarse_pointer" - a touch
// screen as the main pointer, the browser's "(pointer: coarse)" - stands in for an on-screen keyboard.
function keeps_focus_after_send( coarse_pointer )
{
   return !coarse_pointer;
}

// NOTE: The server keeps each message as a queue item of at most 3000 characters since
// 2026-10-01 ("c_default_max_deque_item_size" in "ciyam_variables.cpp", 8000 before), which
// holds the text encoded with the sender's name - measured at 2233 bytes of text for "admin"
// and 2230 for "verify-a", a byte less for each letter of the name, so 2226 for the longest.
// The server lowered it so a thousand rooms fit in memory, keeping its reserve in the figure itself,
// so the chat stops just under it (QST-004). It is bytes, not characters: "é" is two and most
// emoji four.
const c_max_message_bytes = 2200;

function message_bytes( text )
{
   var value = String( text || "" );

   if( typeof TextEncoder !== "undefined" )
      return new TextEncoder( ).encode( value ).length;

   return unescape( encodeURIComponent( value ) ).length;
}

// NOTE: A message comes as one line, its text escaped by the web session (2026-10-29, agreed - the text and JSON
// formats alike): "\\" a backslash, "\n" a line break, "\r" a carriage return and "\t" a tab. Nothing else follows a backslash;
// were it to, it is kept as it came.
const c_message_escapes = { "\\": "\\", "n": "\n", "r": "\r", "t": "\t" };

function unescape_message_text( text )
{
   return String( text || "" ).replace( /\\([\s\S])/g, function( all, c )
   {
      return c_message_escapes.hasOwnProperty( c ) ? c_message_escapes[ c ] : all;
   } );
}

function parse_fetch_response( response )
{
   var result = { error: "", members: [ ], messages: [ ], rooms: [ ], pinned: [ ], has_new: false };

   if( is_error_response( response ) )
   {
      result.error = error_text( response );

      return result;
   }

   if( !response )
      return result;

   // NOTE: One line a message - see "unescape_message_text( )".
   var lines = response.split( "\n" );

   result.members = parse_members( lines[ 0 ] );

   for( var i = 1; i < lines.length; i++ )
   {
      var line = lines[ i ];

      if( line === "" )
         continue;

      var entry = parse_message_line( line );

      if( entry === null )
         continue;

      if( entry.kind === c_kind_none )
         continue;
      else if( entry.kind === c_kind_room )
         result.rooms.push( entry );
      else
      {
         result.messages.push( entry );

         // NOTE: Every read of a room returns its pinned messages first (2026-10-14) - the room's whole pinned set,
         // each time, so they are not news.
         if( entry.pinned )
            result.pinned.push( entry );
         else
            result.has_new = true;
      }
   }

   result.messages = pair_private_copies( result.messages );

   // NOTE: Pinned ones come first, out of time - put back in their place, so a whole read draws them where they were said.
   if( result.pinned.length > 0 )
      result.messages = in_time_order( result.messages );

   return result;
}

// NOTE: A sender who puts their own name in "for" gets a copy of their private message - and
// the ":issued (message sent to ...)" receipt for it carries the same unique. The two are one
// thing: the receipt's recipients go onto the copy, and the receipt is dropped. Left as two,
// the chat would draw whichever came first and skip the other as already drawn.
function pair_private_copies( messages )
{
   var copies = { };

   ( messages || [ ] ).forEach( function( entry )
   {
      if( entry && ( entry.kind === c_kind_chat ) && entry.private )
         copies[ entry.unique + " " + entry.sender ] = entry;
   } );

   return ( messages || [ ] ).filter( function( entry )
   {
      var event = entry && entry.event;

      if( !event || ( event.verb !== "issued" ) || ( event.issued_kind !== "message" ) )
         return true;

      var copy = copies[ entry.unique + " " + entry.sender ];

      if( !copy )
         return true;

      copy.recipients = ( event.recipients || [ ] ).filter( function( name ) { return name !== entry.sender; } );

      return false;
   } );
}

// NOTE: The small label on a private message. A copy the user sent says who it went to;
// one they received can only say it was sent to them - the server does not say who else.
// NOTE: Who it is to, beside the crossed-out eye - the amber and the eye say private (2026-10-28: "private ·" said it twice).
function private_label( entry )
{
   if( entry.recipients && entry.recipients.length )
      return { text: "Private to " + entry.recipients.join( ", " ),
       title: "Private - only you and " + entry.recipients.join( ", " ) + " can see this" };

   return { text: "Private to you", title: "Private - sent to you, not to the whole room" };
}

// NOTE: What the message box says about who will see what is typed - 2026-09-28: a
// private mode that stays on after sending is only safe if it cannot be missed. Private is
// shown by colour and by words together - "Private to" and "Send privately" - never colour
// alone. Editing a private message is private too, and keeps "Save edit".
//
// "send_short" is for a phone, where "Send privately" would squeeze the box -
// 2026-09-28: there it is just "Send", the amber and the heading still saying private.
function composer_mode( recipients, editing, edit_private )
{
   var to_people = ( recipients || [ ] ).length > 0;

   if( editing )
      return { is_private: !!edit_private, label: edit_private ? "Editing a private message" : "", send: "Save edit", send_short: "Save edit" };

   return { is_private: to_people, label: to_people ? "Private to" : "", send: to_people ? "Send privately" : "Send", send_short: "Send" };
}

// NOTE: The message box's faint words - who it goes to, and the key that records where it would ("by_key").
function composer_faint( recipients, to, by_key )
{
   if( recipients.length > 0 )
      return "Private message to " + recipients.join( ", " );

   return "Message " + to + ( by_key ? ", or Alt-M to record" : "" );
}

// NOTE: Alt-M, for microphone (2027-01-01) - not Alt-R, which graphics cards' own software takes before a browser sees it, nor AltGr, which
// is Ctrl and Alt. A Mac's Alt-M types a micro sign, and a Russian or Greek keyboard a letter of its own, so there it is known by the
// key's place - but only for a letter, as a French keyboard has its comma there.
function is_voice_key( event )
{
   if( !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat )
      return false;

   var key = String( event.key ).toLowerCase( );

   return ( key === "m" ) || ( key === "\u00b5" ) || ( ( event.code === "KeyM" ) && /^[^a-z]$/.test( key ) && /^\p{L}$/u.test( key ) );
}

// NOTE: Time-outs (ISS-020). The server gives up on a request after about 5.5 seconds - "Error: Timed out
// waiting for web session response." - but may still finish it, and its late answer could
// reach the next request. The chat then absorbs any late answer, re-reads what is on screen,
// and after this many in a row gives up on the session.
const c_max_timeouts_in_row = 3;

function is_timeout_response( response )
{
   return is_error_response( response ) && ( error_text( response ).indexOf( "Timed out waiting for web session response" ) === 0 );
}

// NOTE: Whether a message whose send timed out reached the room after all, judged from the
// room re-read whole. "pending" is { me, text, after, edit }: "after" is the start point the
// chat held before sending - a server unique, so the browser's clock plays no part - and
// "edit" the unique of a message being edited. Rows are { unique, sender, text }.
function arrived_after_timeout( rows, pending )
{
   return ( rows || [ ] ).some( function( row )
   {
      if( ( row.sender !== pending.me ) || ( row.text !== pending.text ) )
         return false;

      if( pending.edit )
         return row.unique === pending.edit;

      return Number( row.unique ) >= Number( pending.after || 0 );
   } );
}

// NOTE: The message Up edits from an empty message box - the newest of the person's own the conversation shows, as
// Element does (2026-10-15). "rows" are { unique, editable, text, private }, oldest first; null when there is none.
function last_editable( rows )
{
   for( var i = ( rows || [ ] ).length - 1; i >= 0; i-- )
   {
      if( rows[ i ] && rows[ i ].editable && ( String( rows[ i ].text || "" ).trim( ) !== "" ) )
         return rows[ i ];
   }

   return null;
}

// NOTE: An edit saved as it was opened - both as they would be sent - so nothing need be (2026-10-31). Space at either end
// does not count, as the box's own is not sent.
function edit_unchanged( original, text )
{
   return String( original || "" ).trim( ) === String( text || "" ).trim( );
}

// NOTE: The "for" value that edits a message: its unique, with "!" in front for a private one
// (2026-09-28). The server keeps public and private apart - an edit must say which, and
// the wrong one is refused ("Source message must not be modified to or from private.").
function edit_for_value( unique, is_private )
{
   return ( is_private ? c_private_marker : "" ) + unique;
}

// NOTE: Adding the sender to "for" is how they keep a copy of what they sent
// (2026-09-27) - otherwise they get only the ":issued" receipt.
function with_sender( recipients, sender )
{
   var list = ( recipients || [ ] ).slice( );

   if( sender && ( list.indexOf( sender ) < 0 ) )
      list.push( sender );

   return list;
}

// NOTE: The options a message someone wrote is sent with - an edit "for" the one it edits ("edit_for"), a private one "for" its
// people (the sender among them), and, but for an edit, "alert" (2026-12-09): the node alerts the phones of those it is for who are
// away from the chat. Never what a page sends for itself - a call's set-up, a key, a reaction or a pin.
function send_message_options( sent, edit_for, people, file, label )
{
   // NOTE: A file attached ("file=<stored name>", 2026-12-15) - kept with it by the node, an edit's too (the node keeps it, and
   // only a new message is counted as using it). A new one's label with it ("attachment_label( )", 2026-12-16).
   var attached = file ? "file=" + file + ";" + ( ( label && !edit_for ) ? "label=" + label + ";" : "" ) : "";

   if( edit_for )
      return "for=" + edit_for + ";" + attached + "text=" + sent;

   return "alert=1;" + ( ( people && ( people.length > 0 ) ) ? "for=" + people.join( "," ) + ";" : "" ) + attached + "text=" + sent;
}

// ---- Attachments (2026-12-15, "File Uploads and Quotas" in the vault) - a file in its sender's own files, named by its hash, kept
// with the message by the node ("file=") as "<stored name>\r" before the rest: "<size>\r<name>\r<words>", or in a room with a key
// all of that sealed. A message of its own kind since 2026-12-16 ("_@ ", "_@X" sealed) - before then an ordinary one, "F\r" before
// its stored name; either read back as "F\r<stored name>\r...", or "X\rF\r<stored name>\r<the sealed rest>" ("unprefixed_remainder( )").
// Never with a private message (2026-12-16).

const c_attachment_prefix = "F";

// NOTE: At most this much a file, said before it is sent - 25 MB to start, under the node's own limit for a post (100 MB).
const c_attachment_most_bytes = 25 * 1000 * 1000;

// NOTE: How long a file's name is kept with it, at most - the rest cut, as a message has only so much room once sealed.
const c_attachment_name_most = 120;

// NOTE: A stored name - the SHA-256 of the file as kept (of the sealed bytes for a sealed one), and a short extension unless sealed.
function is_attachment_name( name )
{
   return /^[0-9a-f]{64}(\.[a-z0-9]{1,8})?$/.test( String( name || "" ) );
}

// NOTE: The name a file is kept at - its hash, and the extension of its own name so a picture is served as one; none when sealed,
// as nothing about it is to be told by its name.
function attachment_stored_name( hash, name, sealed )
{
   if( sealed )
      return hash;

   var found = /\.([a-z0-9]{1,8})$/.exec( String( name || "" ).toLowerCase( ) );

   return hash + ( found ? "." + found[ 1 ] : "" );
}

// NOTE: What goes with the file in the message - its size, its name (on one line, cut short) and the words written with it.
function attachment_text( size, name, words )
{
   return Math.max( 0, Math.floor( Number( size ) || 0 ) ) + "\r" + attachment_clean_name( name ) + "\r" + String( words || "" );
}

// NOTE: A file's name as a message gives it - on one line, cut short, "file" for none - for its label too (2026-12-16).
function attachment_clean_name( name )
{
   return String( name || "" ).replace( /[\r\n\t]+/g, " " ).trim( ).substring( 0, c_attachment_name_most ) || "file";
}

// NOTE: A file's label for its sender's own files (2026-12-16: there it showed only its hash) - its name, sealed with the room's key
// where the message was ("attachment_label_sealed( )"), in hex for the node to keep beside it ("label="); "" for nothing, or too much
// for the node to keep. Read back as it was, or "" for anything else.
const c_attachment_label_most = 1024;

// NOTE: A name sealed for its label - sealed as bytes ("seal_bytes( )": no padding, 32 bytes more than the name; sealed as a message
// is, padded to a thousand, it was too long to keep) - as "X", CR and their hex; and those bytes from that again, or null.
function attachment_label_sealed( bytes )
{
   return "X\r" + Array.from( bytes || [ ] ).map( function( b ) { return ( b < 16 ? "0" : "" ) + b.toString( 16 ); } ).join( "" );
}

function attachment_label_opening( text )
{
   var found = /^X\r((?:[0-9a-f]{2})+)$/.exec( String( text || "" ) );

   return found ? new Uint8Array( hex_bytes( found[ 1 ] ) ) : null;
}

function attachment_label( text )
{
   var bytes = new TextEncoder( ).encode( String( text || "" ) );

   if( ( bytes.length === 0 ) || ( bytes.length > c_attachment_label_most ) )
      return "";

   return Array.from( bytes ).map( function( b ) { return ( b < 16 ? "0" : "" ) + b.toString( 16 ); } ).join( "" );
}

function attachment_label_text( label )
{
   var hex = String( label || "" );

   if( !/^([0-9a-f]{2})+$/.test( hex ) )
      return "";

   try
   {
      return new TextDecoder( "utf-8", { fatal: true } ).decode( new Uint8Array( hex_bytes( hex ) ) );
   }
   catch( e )
   {
      return "";
   }
}

// NOTE: That read back - { size, name, words } - or null. Its first two breaks a CR or, once it has been sealed and opened, a line
// break (sealing takes a CR as one) - the size and the name never hold one.
function attachment_details( text )
{
   var value = String( text || "" );
   var first = value.search( /[\r\n]/ );
   var second = ( first < 0 ) ? -1 : value.substring( first + 1 ).search( /[\r\n]/ );

   if( second >= 0 )
      second += first + 1;

   if( second < 0 )
      return null;

   var size = value.substring( 0, first );
   // NOTE: As sent by another's client, so without what can't be seen (2026-12-29) - one turning the letters around made an ".exe" read as a ".pdf".
   var name = value.substring( first + 1, second ).replace( new RegExp( c_display_hidden.source, "g" ), "" ).trim( );

   if( !/^[0-9]+$/.test( size ) || ( second === first + 1 ) )
      return null;

   return { size: Number( size ), name: name || "file", words: value.substring( second + 1 ) };
}

// NOTE: Whether a file in a message is drawn as a picture ("is_picture( name )" - "file_is_picture( )") - not an SVG, only ever saved.
function attachment_drawn( name, is_picture )
{
   return !/\.svg$/i.test( String( name || "" ) ) && is_picture( name );
}

// NOTE: A message's attachment as { stored, sealed, size, name, words }, or null. "sealed" is the sealed part to open ("X\r...")
// when it was sealed - its size, name and words then known only once opened ("attachment_details( )") - and "" when it was not.
function attachment_of( text )
{
   var value = String( text || "" );
   var sealed = ( value.indexOf( "X\r" + c_attachment_prefix + "\r" ) === 0 );

   if( sealed )
      value = value.substring( 2 );

   if( value.indexOf( c_attachment_prefix + "\r" ) !== 0 )
      return null;

   var rest = value.substring( 2 );
   var cut = rest.indexOf( "\r" );

   if( ( cut < 0 ) || !is_attachment_name( rest.substring( 0, cut ) ) )
      return null;

   var stored = rest.substring( 0, cut );

   rest = rest.substring( cut + 1 );

   if( sealed )
      return { stored: stored, sealed: "X\r" + rest, size: 0, name: "", words: "" };

   var details = attachment_details( rest );

   return ( details === null ) ? null : { stored: stored, sealed: "", size: details.size, name: details.name, words: details.words };
}

// NOTE: An attachment on one line, for the places that show plain text - the pinned line, a notification, Home.
function attachment_line( attachment )
{
   var words = strip_format( reply_words( attachment.words ) ).trim( );
   var seconds = voice_seconds( attachment.name );
   var line = ( seconds < 0 ) ? "\uD83D\uDCCE " + attachment.name : "\uD83C\uDFA4 Voice message (" + clock_text( seconds ) + ")";

   return line + ( ( words !== "" ) ? " - " + words : "" );
}

// ---- Voice messages (2026-12-28, "chat_voice.js") - recorded in the chat and sent as any file is. Told from another by its name alone,
// which has its length too, so that it is shown before the file is fetched - and reads well in the console and Your files.

// NOTE: At most this long - two minutes, under 1 MB as asked for: a browser may take "c_voice_bits_per_second" as no more than a wish.
const c_voice_most_seconds = 120;

const c_voice_bits_per_second = 48000;

// NOTE: What is asked of the browser, in this order - AAC first, as every phone and browser plays it; the rest where it can't be recorded.
const c_voice_types = [ "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus" ];

// NOTE: The files played in the chat, by extension - "webm" only as a voice message, as another is as likely a video.
const c_audio_types = { aac: "audio/aac", flac: "audio/flac", m4a: "audio/mp4", mp3: "audio/mpeg", oga: "audio/ogg", ogg: "audio/ogg",
 opus: "audio/ogg", wav: "audio/wav", weba: "audio/webm", webm: "audio/webm" };

const c_voice_rates = [ 1, 1.5, 2 ];

// NOTE: How many played ones are kept in mind on this device - the oldest forgotten first.
const c_max_voice_played = 500;

const c_storage_voice_rate = "cws.voice_rate";
const c_storage_voice_played_by_name = "cws.voice_played@";

// NOTE: Minutes and seconds - "0:42", "12:05".
function clock_text( seconds )
{
   var whole = Math.max( 0, Math.floor( Number( seconds ) || 0 ) );

   return Math.floor( whole / 60 ) + ":" + ( ( whole % 60 < 10 ) ? "0" : "" ) + ( whole % 60 );
}

// NOTE: The first of "c_voice_types" the browser can record ("can_record( type )"), or "" to leave it to the browser.
function voice_type( can_record )
{
   var found = c_voice_types.filter( function( type ) { return can_record( type ); } );

   return ( found.length > 0 ) ? found[ 0 ] : "";
}

// NOTE: With when it was recorded ("when" a Date, 2026-12-29) - two of one length were otherwise saved under one name. No ":", which Windows
// doesn't allow in a file's name.
function voice_file_name( seconds, type, when )
{
   function pad( n )
   {
      return ( n < 10 ) ? ( "0" + n ) : String( n );
   }

   var whole = Math.max( 1, Math.round( Number( seconds ) || 0 ) );
   var kind = String( type || "" ).toLowerCase( );
   var extension = ( kind.indexOf( "audio/webm" ) === 0 ) ? "webm" : ( ( kind.indexOf( "audio/ogg" ) === 0 ) ? "ogg" : "m4a" );

   var recorded = when.getFullYear( ) + "-" + pad( when.getMonth( ) + 1 ) + "-" + pad( when.getDate( ) ) + " " + pad( when.getHours( ) ) + "-"
    + pad( when.getMinutes( ) ) + "-" + pad( when.getSeconds( ) );

   return "Voice message " + recorded + " " + Math.floor( whole / 60 ) + "m" + pad( whole % 60 ) + "s." + extension;
}

// NOTE: How long the voice message of that name is, or -1 for any other file. The first ones sent have no date and time.
function voice_seconds( name )
{
   var found = /^Voice message (?:\d{4}-\d\d-\d\d \d\d-\d\d-\d\d )?(\d{1,2})m([0-5]\d)s\.(m4a|webm|ogg)$/.exec( String( name || "" ) );

   return found ? ( Number( found[ 1 ] ) * 60 ) + Number( found[ 2 ] ) : -1;
}

// NOTE: What a file is played as, or "" for one that is not.
function audio_type( name )
{
   var found = /\.([a-z0-9]+)$/i.exec( String( name || "" ) );
   var extension = found ? found[ 1 ].toLowerCase( ) : "";

   if( !c_audio_types.hasOwnProperty( extension ) || ( ( extension === "webm" ) && ( voice_seconds( name ) < 0 ) ) )
      return "";

   return c_audio_types[ extension ];
}

// NOTE: Where an arrow key takes what is played ("way" -1 or 1), "at" and "length" in seconds - by less in a short one, and never past
// either end.
function audio_step( at, length, way )
{
   var step = ( length > 30 ) ? 5 : 1;

   return Math.min( Math.max( at + ( way * step ), 0 ), length );
}

function next_voice_rate( rate )
{
   return c_voice_rates[ ( c_voice_rates.indexOf( Number( rate ) ) + 1 ) % c_voice_rates.length ];
}

function parse_voice_rate( stored )
{
   return ( c_voice_rates.indexOf( Number( stored ) ) >= 0 ) ? Number( stored ) : 1;
}

// NOTE: The voice message to play after "key" - the next below it from someone else and not yet played - or "" for none. "voices" are
// those in the conversation, in order: { key, mine }.
function next_voice( voices, key, played )
{
   var at = voices.map( function( voice ) { return voice.key; } ).lastIndexOf( key );

   if( at < 0 )
      return "";

   var left = voices.slice( at + 1 ).filter( function( voice ) { return !voice.mine && ( played.indexOf( voice.key ) < 0 ); } );

   return ( left.length > 0 ) ? left[ 0 ].key : "";
}

function parse_voice_played( stored )
{
   try
   {
      var value = JSON.parse( stored );

      return Array.isArray( value ) ? value.filter( function( key ) { return typeof key === "string"; } ) : [ ];
   }
   catch( e )
   {
      return [ ];
   }
}

function with_voice_played( played, key )
{
   return played.filter( function( other ) { return other !== key; } ).concat( [ key ] ).slice( -c_max_voice_played );
}

// NOTE: Rooms arrive in allocation order. Sort unread first so that anything
// wanting attention rises, then by room number for a stable ordering.
function derive_room_list( rooms )
{
   var sorted = rooms.slice( );

   sorted.sort( function( lhs, rhs )
   {
      if( ( lhs.unread > 0 ) !== ( rhs.unread > 0 ) )
         return ( lhs.unread > 0 ) ? -1 : 1;

      if( lhs.room < rhs.room )
         return -1;
      else if( lhs.room > rhs.room )
         return 1;

      return 0;
   } );

   return sorted;
}

// NOTE: Members are returned in the order the server holds them. Show the
// connected ones first, then alphabetically, so the list does not jump about
// as session counts change.
function apply_presence( members )
{
   var sorted = members.slice( );

   sorted.sort( function( lhs, rhs )
   {
      if( lhs.online !== rhs.online )
         return lhs.online ? -1 : 1;

      if( lhs.name < rhs.name )
         return -1;
      else if( lhs.name > rhs.name )
         return 1;

      return 0;
   } );

   return sorted;
}

// NOTE: Polling reads forward from one past the last unique seen. The value is
// kept as a zero padded string of the same width the server uses.
function next_start_point( messages )
{
   var last = "";

   for( var i = 0; i < messages.length; i++ )
   {
      var unique = messages[ i ].unique;

      if( unique && ( unique > last ) )
         last = unique;
   }

   if( last === "" )
      return "";

   var next = String( parseInt( last, 10 ) + 1 );

   while( next.length < c_unique_length )
      next = "0" + next;

   return next;
}

// NOTE: A 13 digit millisecond key. Kept as a helper so that callers do not
// scatter the conversion, and so a test can pin the formatting.
function unique_to_time( unique )
{
   var value = parseInt( unique, 10 );

   if( isNaN( value ) )
      return "";

   var when = new Date( value );

   function pad( n )
   {
      return ( n < 10 ) ? ( "0" + n ) : String( n );
   }

   return pad( when.getHours( ) ) + ":" + pad( when.getMinutes( ) ) + ":" + pad( when.getSeconds( ) );
}

// NOTE: The 13 digit unique is Unix seconds with a three digit sequence counter, so it
// lands in the millisecond place and "new Date" reads it correctly. The counter is not a
// real millisecond value, which is why nothing here ever displays sub-second precision.
function unique_to_date( unique )
{
   var value = parseInt( unique, 10 );

   if( isNaN( value ) )
      return null;

   var when = new Date( value );

   return isNaN( when.getTime( ) ) ? null : when;
}

// NOTE: Local calendar day, used to decide where a day divider belongs. Built from the
// local getters rather than toISOString, which would group by UTC and put the divider in
// the wrong place for anyone far from Greenwich - us included.
function day_key( unique )
{
   var when = unique_to_date( unique );

   if( when === null )
      return "";

   function pad( n )
   {
      return ( n < 10 ) ? ( "0" + n ) : String( n );
   }

   return when.getFullYear( ) + "-" + pad( when.getMonth( ) + 1 ) + "-" + pad( when.getDate( ) );
}

// NOTE: Whole days between two dates, comparing calendar days rather than elapsed time -
// 23:59 to 00:01 is one day apart, not zero.
function days_between( from, to )
{
   var a = new Date( from.getFullYear( ), from.getMonth( ), from.getDate( ) );
   var b = new Date( to.getFullYear( ), to.getMonth( ), to.getDate( ) );

   return Math.round( ( b - a ) / 86400000 );
}

// NOTE: Follows the convention Element uses - "Today", "Yesterday", then the weekday name
// while it is still unambiguous. Seven days back is the same weekday as today, so the
// name stops being a useful label at that point and the full date is given instead. The
// year is added only when it differs, which keeps the common case short.
//
// "p_now" is injectable so this can be tested against a fixed day.
function day_label( unique, p_now )
{
   var when = unique_to_date( unique );

   if( when === null )
      return "";

   var now = ( p_now == null ) ? new Date( ) : p_now;

   var diff = days_between( when, now );

   if( diff === 0 )
      return "Today";

   if( diff === 1 )
      return "Yesterday";

   if( ( diff > 1 ) && ( diff < 7 ) )
      return c_weekdays_long[ when.getDay( ) ];

   return c_weekdays_long[ when.getDay( ) ] + " " + date_text( when );
}

// NOTE: Days as yyyy-mm-dd (2026-10-31: "becoming a more widely accepted global standard") - the same
// wherever the browser is, its weekdays included.
const c_weekdays_long = [ "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" ];
const c_weekdays_short = [ "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" ];

function date_text( when )
{
   return when_day_text( when.getFullYear( ), when.getMonth( ) + 1, when.getDate( ) );
}

// NOTE: Unix seconds as "2026-11-07 17:00", local time.
function unix_label( seconds )
{
   var when = new Date( seconds * 1000 );

   return date_text( when ) + " " + when_pad( when.getHours( ) ) + ":" + when_pad( when.getMinutes( ) );
}

// NOTE: A room's close time (Unix seconds) against now - "" when it has none, "closing" in its last hour (as the console's
// "irc.cin" shows "[CLOSING]"), "closed" from then on. "p_now" is injectable for the tests.
function room_close_state( closes, p_now )
{
   if( typeof closes !== "number" )
      return "";

   var now = Math.floor( ( ( p_now == null ) ? new Date( ) : p_now ).getTime( ) / 1000 );

   if( now >= closes )
      return c_room_closed;

   if( closes - now <= c_room_closing_seconds )
      return c_room_closing;

   return c_room_open;
}

// NOTE: "Closes today 17:00", "Closes tomorrow 09:30", "Closes Fri 17:00" within the week, then the date; "Closed"
// once it has.
function room_close_label( closes, p_now )
{
   var state = room_close_state( closes, p_now );

   if( state === "" )
      return "";

   if( state === c_room_closed )
      return "Closed";

   var now = ( p_now == null ) ? new Date( ) : p_now;
   var when = new Date( closes * 1000 );

   function pad( n )
   {
      return ( n < 10 ) ? ( "0" + n ) : String( n );
   }

   var time = pad( when.getHours( ) ) + ":" + pad( when.getMinutes( ) );

   var diff = days_between( now, when );

   var day;

   if( diff === 0 )
      day = "today";
   else if( diff === 1 )
      day = "tomorrow";
   else if( diff < 7 )
      day = c_weekdays_short[ when.getDay( ) ];
   else
      day = date_text( when );

   return "Closes " + day + " " + time;
}

// NOTE: A "datetime-local" field's value ("2026-11-06T17:00", local time) as Unix seconds, or null.
function close_time_from_input( value )
{
   if( !/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}/.test( value || "" ) )
      return null;

   var when = new Date( value );

   if( isNaN( when.getTime( ) ) )
      return null;

   return Math.floor( when.getTime( ) / 1000 );
}

// NOTE: The day and time picker ("when_picker.js" - 2026-10-31: the browser's own could not take the Select asked
// for). Its value is a "datetime-local" field's ("2026-11-06T17:00", local time), so "close_time_from_input( )" reads it; it
// shows days as yyyy-mm-dd (2026-10-31: "becoming a more widely accepted global standard"); weeks start on Monday.
const c_when_weekdays = [ "Mo", "Tu", "We", "Th", "Fr", "Sa", "Su" ];

const c_when_months = [ "January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
 "November", "December" ];

const c_when_before = "before";
const c_when_after = "after";

function when_pad( n )
{
   return ( n < 10 ) ? ( "0" + n ) : String( n );
}

// NOTE: A day as "2026-11-06" ("month" from 1).
function when_day_text( year, month, day )
{
   return year + "-" + when_pad( month ) + "-" + when_pad( day );
}

function when_value( year, month, day, hour, minute )
{
   return when_day_text( year, month, day ) + "T" + when_pad( hour ) + ":" + when_pad( minute );
}

// NOTE: A value's parts, or null for anything that is not a real day and time.
function when_parts( value )
{
   var found = String( value || "" ).match( /^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2})$/ );

   if( found === null )
      return null;

   var parts = { year: Number( found[ 1 ] ), month: Number( found[ 2 ] ), day: Number( found[ 3 ] ),
    hour: Number( found[ 4 ] ), minute: Number( found[ 5 ] ) };

   if( ( parts.month < 1 ) || ( parts.month > 12 ) || ( parts.day < 1 ) || ( parts.day > when_month_length( parts.year, parts.month ) )
    || ( parts.hour > 23 ) || ( parts.minute > 59 ) )
      return null;

   return parts;
}

function when_month_length( year, month )
{
   return new Date( year, month, 0 ).getDate( );
}

// NOTE: "2026-11-06 17:00", or "" for no value.
function when_label( value )
{
   var parts = when_parts( value );

   if( parts === null )
      return "";

   return when_day_text( parts.year, parts.month, parts.day ) + " " + when_pad( parts.hour ) + ":" + when_pad( parts.minute );
}

// NOTE: "November 2026".
function when_month_label( year, month )
{
   return c_when_months[ month - 1 ] + " " + year;
}

// NOTE: The month "delta" months on - { year, month }.
function when_add_months( year, month, delta )
{
   var index = ( year * 12 ) + ( month - 1 ) + delta;

   return { year: Math.floor( index / 12 ), month: ( ( index % 12 ) + 12 ) % 12 + 1 };
}

// NOTE: A month as six weeks from the Monday on or before its first - each day's "text" ("2026-11-06") and whether it is
// "outside" the month (shown faint, still chosen by a click).
function when_month_grid( year, month )
{
   var first = new Date( year, month - 1, 1 );
   var lead = ( first.getDay( ) + 6 ) % 7;

   var days = [ ];

   for( var i = 0; i < 42; i++ )
   {
      var when = new Date( year, month - 1, 1 - lead + i );

      days.push( { year: when.getFullYear( ), month: when.getMonth( ) + 1, day: when.getDate( ),
       text: when_day_text( when.getFullYear( ), when.getMonth( ) + 1, when.getDate( ) ), outside: ( when.getMonth( ) + 1 ) !== month } );
   }

   return days;
}

// NOTE: The day "delta" days on from "2026-11-06" (a week is 7, either way) - as text.
function when_add_days( text, delta )
{
   var parts = String( text ).split( "-" ).map( Number );
   var when = new Date( parts[ 0 ], parts[ 1 ] - 1, parts[ 2 ] + delta );

   return when_day_text( when.getFullYear( ), when.getMonth( ) + 1, when.getDate( ) );
}

// NOTE: Whether some time of a day ("2026-11-06") falls between "min" and "max" (values, either "" for no limit) - a day
// outside cannot be chosen at all. The values sort as text, so they compare as it.
function when_day_allowed( text, min, max )
{
   return ( !min || ( text >= min.substring( 0, 10 ) ) ) && ( !max || ( text <= max.substring( 0, 10 ) ) );
}

// NOTE: A value against the limits - "before" "min", "after" "max", or "".
function when_range_problem( value, min, max )
{
   if( min && ( value < min ) )
      return c_when_before;

   if( max && ( value > max ) )
      return c_when_after;

   return "";
}

// NOTE: The time first offered - the next whole hour (from "p_now"), and the day it falls on.
function when_first_offered( p_now )
{
   var now = ( p_now == null ) ? new Date( ) : p_now;
   var next = new Date( now.getFullYear( ), now.getMonth( ), now.getDate( ), now.getHours( ) + 1, 0 );

   return when_value( next.getFullYear( ), next.getMonth( ) + 1, next.getDate( ), next.getHours( ), 0 );
}

// NOTE: The full stamp shown on hover. Seconds are included because the sequence counter
// makes same-second ordering visible, and without them two adjacent entries can look like
// they arrived out of order.
function unique_to_full( unique )
{
   var when = unique_to_date( unique );

   if( when === null )
      return "";

   return c_weekdays_short[ when.getDay( ) ] + " " + date_text( when ) + " " + when_pad( when.getHours( ) ) + ":" + when_pad( when.getMinutes( ) )
    + ":" + when_pad( when.getSeconds( ) );
}

// NOTE: A stable colour index so that a participant keeps the same colour
// between sessions and between clients.
function sender_colour_index( name )
{
   if( !name )
      return 1;

   var hash = 0;

   for( var i = 0; i < name.length; i++ )
      hash = ( ( hash * 31 ) + name.charCodeAt( i ) ) % 100003;

   return ( hash % c_num_sender_colours ) + 1;
}

function is_entrance_room( room )
{
   return ( room === c_entrance_room );
}

function is_reserved_room( room )
{
   return ( room === c_reserved_room );
}

// NOTE: Decides whether the composer should accept input, and why not when it should not.
// Kept here rather than in the view so the rules are covered by the regression tests.
//
// Three separate restrictions apply:
//  - the entrance room is a lobby and never accepts messages
//  - the reserved room is kept for invitations and admin messages
//  - a room may be set to owner-only or locked with the "posts" option
//
// And a room past its close time (2026-10-30) takes nothing from anyone, admin included.
function posting_status( room, entry, username, is_admin, p_now )
{
   if( is_entrance_room( room ) )
      return { can_post: false, reason: "The entrance room is a lobby - pick a room to chat in." };

   if( is_reserved_room( room ) && !is_admin )
      return { can_post: false, reason: "Room 0000001 is reserved for invitations and admin messages." };

   if( entry && ( room_close_state( entry.closes, p_now ) === c_room_closed ) )
      return { can_post: false, locked: true, closed: true, reason: "This room has closed - nothing more can be posted." };

   var posts = ( entry && entry.posts ) ? entry.posts : c_posts_any;

   if( posts === c_posts_none )
      return { can_post: false, locked: true, reason: "This room is locked - nobody can post." };

   // NOTE: Nothing posted, edited or pinned - only reactions, and none by the owner, whose script refuses them (2026-10-31).
   if( posts === c_posts_react )
   {
      if( ( ( entry && entry.owner ) ? entry.owner : "" ) === username )
         return { can_post: false, locked: true, react_only: true, no_react: true,
          reason: "This room takes reactions only - and not from its owner." };

      return { can_post: false, locked: true, react_only: true, reason: "This room takes reactions only." };
   }

   if( posts === c_posts_own )
   {
      var owner = ( entry && entry.owner ) ? entry.owner : "";

      if( ( owner !== username ) && !is_admin )
         return { can_post: false, locked: true, reason: "Only the room owner can post here." };
   }

   return { can_post: true, reason: "" };
}

// NOTE: Read markers - which message each member has read up to, from "extra=TIME". Since the server's
// change of 2026-09-30 a read point is the unique of the last message that member's read returned
// (it was the time of the read), so they have read everything up to and including it, and their
// marker goes under the last message (or notice) at or before it. The user's own is left out, as
// are members with no read point or none reaching the first message. Returns { <unique>: [ names ] },
// names in order.
function seen_by( uniques, members, me )
{
   var marks = { };

   ( members || [ ] ).forEach( function( member )
   {
      if( !member.read || ( member.name === me ) )
         return;

      var read = Number( member.read );

      var last = "";

      ( uniques || [ ] ).forEach( function( unique )
      {
         if( Number( unique ) <= read )
            last = unique;
      } );

      if( last === "" )
         return;

      ( marks[ last ] = marks[ last ] || [ ] ).push( member.name );
   } );

   Object.keys( marks ).forEach( function( unique ) { marks[ unique ].sort( ); } );

   return marks;
}

// ---- A quieter conversation (2026-10-28: centred notices among left-aligned messages, every message with its own time and
// name, "Seen by" lines between them - cluttered)

// NOTE: How long apart two of one person's messages may be and still be drawn as one run - the name and time on the first only.
const c_message_run_ms = 5 * 60 * 1000;

// NOTE: Whether a message from "sender" at "unique" goes on the run of the one before it, from "prev_sender" at "prev_unique" -
// the same person, in order, within five minutes. The caller sees to the rest: nothing else between them, and the same day.
function continues_run( prev_sender, prev_unique, sender, unique )
{
   var gap = Number( unique ) - Number( prev_unique );

   return ( sender !== "" ) && ( sender === prev_sender ) && !isNaN( gap ) && ( gap >= 0 ) && ( gap <= c_message_run_ms );
}

// NOTE: A run of notices of one kind ("joined", "left the room") as one line - "tester-1, tester-2 and verify-a joined", or the
// first "most" and how many others: "claim-1, keep-1, test-99 and 25 others joined". Each person once, in order.
function notice_run( names, verb, most )
{
   var seen = { };
   var people = ( names || [ ] ).filter( function( name ) { return seen.hasOwnProperty( name ) ? false : ( seen[ name ] = true ); } );
   var limit = most || 3;
   var shown = ( people.length > limit ) ? people.slice( 0, limit ) : people;
   var others = people.length - shown.length;

   var text = ( others > 0 ) ? shown.join( ", " ) + " and " + others + ( ( others === 1 ) ? " other " : " others " ) + verb
    : name_list( shown ) + " " + verb;

   return { shown: shown, others: others, text: text };
}

// NOTE: "Seen by" as small initials at the end of the row read up to (2026-10-28: a line of its own between messages) - the
// first "most", then how many more; the whole said in "label".
function seen_chips( names, most )
{
   var list = names || [ ];
   var limit = most || 3;
   var shown = list.slice( 0, limit );

   return { shown: shown, more: list.length - shown.length, label: ( list.length > 0 ) ? "Seen by " + name_list( list ) : "" };
}

// NOTE: Reactions (2026-10-28 and 29) - one of ten, one each on someone else's message: the same again takes it off, another
// replaces it. A web session reads them as the node keeps them: a reaction's two digits, then each person who gave it as six hex of
// the SHA-256 of their name from the eleventh character, an "x" after each, and an "o" between reactions - "014b573fx159e43xo02…".
// Hex has no "o" and no "x", so they cannot be mistaken.
const c_reaction_emojis = [ "👌", "👍", "👎", "🙂", "🙁", "😀", "😲", "🤓", "🤦‍♂️", "❤️" ];
const c_reaction_names = [ "OK", "Thumbs up", "Thumbs down", "Smile", "Frown", "Grin", "Surprised", "Nerd", "Facepalm", "Heart" ];

// NOTE: A reaction with nobody left in it can stay - "05aaaaaaxo09" when someone moves from 09 to 05 (the node only drops an emptied
// first one, 2026-10-31) - so one is allowed, and left out.
const c_reactions_pattern = /^0\d(?:[0-9a-f]{6}x)*(?:o0\d(?:[0-9a-f]{6}x)*)*$/;

// NOTE: A message's reactions - [ { code: "01", people: [ "4b573f", ... ] } ], in the node's order, those with nobody left out - or
// null if "text" is not exactly their form, or nobody has reacted.
function parse_reactions( text )
{
   var value = String( text || "" );

   if( !c_reactions_pattern.test( value ) )
      return null;

   var reactions = value.split( "o" ).map( function( part )
   {
      return { code: part.substring( 0, 2 ), people: part.substring( 2 ).split( "x" ).filter( function( s ) { return s !== ""; } ) };
   } ).filter( function( reaction ) { return reaction.people.length > 0; } );

   return ( reactions.length > 0 ) ? reactions : null;
}

// NOTE: Reactions as shown - each one's emoji, how many gave it, whether one was "mine", and who: "short_names" maps each member's
// six hex to their name; one who is not a member now is "someone".
function reaction_chips( reactions, my_short, short_names )
{
   return ( reactions || [ ] ).map( function( reaction )
   {
      var n = parseInt( reaction.code, 10 );

      var names = reaction.people.map( function( short )
      {
         return ( short === my_short ) ? "you" : ( ( short_names || { } )[ short ] || "someone" );
      } );

      return { code: reaction.code, emoji: c_reaction_emojis[ n ] || "?", count: reaction.people.length,
       mine: reaction.people.indexOf( my_short ) >= 0, label: ( c_reaction_names[ n ] || "Reaction" ) + " - " + name_list( names ) };
   } );
}

// NOTE: What a reaction does, as the node does it - so it is shown at once, before the room is next read whole: one's own taken off
// wherever it was, then given unless it was this one; in the order of their digits.
function apply_reaction( reactions, code, my_short )
{
   var had = "";

   var kept = [ ];

   ( reactions || [ ] ).forEach( function( reaction )
   {
      var people = reaction.people.filter( function( short ) { return short !== my_short; } );

      if( people.length < reaction.people.length )
         had = reaction.code;

      if( people.length > 0 )
         kept.push( { code: reaction.code, people: people } );
   } );

   if( had !== code )
   {
      var found = kept.filter( function( reaction ) { return reaction.code === code; } );

      if( found.length > 0 )
         found[ 0 ].people.push( my_short );
      else
         kept.push( { code: code, people: [ my_short ] } );
   }

   return kept.sort( function( a, b ) { return ( a.code < b.code ) ? -1 : ( ( a.code > b.code ) ? 1 : 0 ); } );
}

// NOTE: A reaction is an edit of someone else's message to its two digits (2026-10-28; a space before them until the
// three-character prefixes, 2026-11-05 - the server knows one by its length, the prefix and the digits).
function reaction_options( unique, code )
{
   return "for=" + unique + ";text=" + code;
}

// NOTE: Polls (2026-10-31: everyone joins, the question is pinned, a close set, then reactions only - the poll itself all in
// the client, so it can be encrypted). A poll is an ordinary message - "📊 <question>", then an option a line, "A) ...", "B) ..."
// - so it reads as it is anywhere. A vote is a reaction to it, so one each: option A's the reaction "00", B's "01" and so on. The
// reactions' emoji are not shown for them (2026-10-31: a serious question would not suit them); the console still shows
// the votes as them, until there are reactions for polls of their own (keycap numbers - yet to be suggested).
const c_poll_marker = "📊";

const c_poll_letters = [ "A", "B", "C", "D", "E", "F", "G", "H", "I", "J" ];
const c_poll_most_question = 200;
const c_poll_most_option = 60;

// NOTE: What is wrong with a poll as written - "" if nothing. Empty options are left out.
function poll_problem( question, options )
{
   var given = ( options || [ ] ).map( function( option ) { return String( option || "" ).trim( ); } ).filter( function( option ) { return option !== ""; } );

   if( String( question || "" ).trim( ) === "" )
      return "Write the question.";

   if( String( question ).trim( ).length > c_poll_most_question )
      return "The question is too long - at most " + c_poll_most_question + " characters.";

   if( given.length < 2 )
      return "Give at least two options.";

   if( given.length > c_poll_letters.length )
      return "At most " + c_poll_letters.length + " options.";

   if( given.some( function( option ) { return option.length > c_poll_most_option; } ) )
      return "An option is too long - at most " + c_poll_most_option + " characters each.";

   var seen = { };

   if( given.some( function( option ) { var key = option.toLowerCase( ); var again = seen[ key ]; seen[ key ] = true; return again; } ) )
      return "Two options are the same.";

   return "";
}

// NOTE: What is wrong with each part of the poll dialog, in the order they are shown (2026-11-04: filled in from the top, not
// every part said what it lacked, and a room's name taken out was never said) - { question, options, voters, name, closes }, each
// "" if nothing. "closes" Unix seconds or null; "now" a Date; "room" null in an open room, or { chosen: <how many vote>, name } for
// a poll with a room of its own.
function poll_field_problems( question, options, closes, now, room )
{
   var problems = { question: "", options: "", voters: "", name: "", closes: "" };
   var asked = String( question || "" ).trim( );

   if( asked === "" )
      problems.question = "Write the question.";
   else if( asked.length > c_poll_most_question )
      problems.question = "The question is too long - at most " + c_poll_most_question + " characters.";

   problems.options = poll_problem( asked || "?", options );

   if( room )
   {
      if( !room.chosen )
         problems.voters = "Choose who votes - Everyone, or some people.";

      var name = String( room.name || "" ).trim( );

      if( name === "" )
         problems.name = "Give its room a name.";
      else if( !is_valid_room_name( name ) )
         problems.name = "5 to 50 letters, digits and spaces (and - + & ( ) '), starting with a letter.";
   }

   if( closes === null || closes === undefined )
      problems.closes = "Choose when voting closes.";
   else if( closes <= Math.floor( now.getTime( ) / 1000 ) )
      problems.closes = "Voting has to close in the future - choose a later time.";

   return problems;
}

// NOTE: The poll's message - each of its lines on one line, empty options left out.
function poll_text( question, options )
{
   var one_line = function( text ) { return String( text || "" ).replace( /\s+/g, " " ).trim( ); };

   var given = ( options || [ ] ).map( one_line ).filter( function( option ) { return option !== ""; } );

   return c_poll_marker + " " + one_line( question ) + given.map( function( option, n )
   {
      return "\n" + c_poll_letters[ n ] + ") " + option;
   } ).join( "" );
}

// NOTE: A poll as it is posted - its text as sent (escaped, or as sealed) after "P\r", which the web session takes off as it sends
// it with the console's prompt prefix ("_? ", or "_?X" when sealed - 2026-11-07: polls went as ordinary messages, so the console
// showed reactions rather than its options). Read back as an ordinary message ("unprefixed_remainder( )").
const c_prompt_marker = "P\r";

function poll_sent( sent )
{
   return c_prompt_marker + String( sent || "" );
}

// NOTE: A message read as a poll - { question, options: [ { code, letter, label } ] } - or null for any other. The options in
// order from A, none missed.
function parse_poll( text )
{
   var lines = String( text || "" ).split( /\r?\n/ ).filter( function( line ) { return line.trim( ) !== ""; } );

   if( ( lines.length < 3 ) || ( lines.length > c_poll_letters.length + 1 ) || ( lines[ 0 ].indexOf( c_poll_marker + " " ) !== 0 ) )
      return null;

   var question = lines[ 0 ].substring( c_poll_marker.length + 1 ).trim( );
   var options = [ ];

   for( var i = 1; i < lines.length; i++ )
   {
      var line = lines[ i ].trim( );
      var letter = c_poll_letters[ i - 1 ];

      if( line.indexOf( letter + ") " ) !== 0 )
         return null;

      var label = line.substring( letter.length + 2 ).trim( );

      if( label === "" )
         return null;

      options.push( { code: "0" + ( i - 1 ), letter: letter, label: label } );
   }

   return ( question === "" ) ? null : { question: question, options: options };
}

// NOTE: A poll's votes from its reactions - each option's count, share and whether it is one's own or leads; reactions that are
// none of its options left out.
function poll_results( poll, reactions, my_short )
{
   var by_code = { };

   ( reactions || [ ] ).forEach( function( reaction ) { by_code[ reaction.code ] = reaction.people || [ ]; } );

   var total = 0;

   var options = poll.options.map( function( option )
   {
      var people = by_code[ option.code ] || [ ];

      total += people.length;

      return { code: option.code, letter: option.letter, label: option.label, count: people.length, mine: people.indexOf( my_short ) >= 0 };
   } );

   var most = Math.max.apply( null, options.map( function( option ) { return option.count; } ) );

   options.forEach( function( option )
   {
      option.percent = total ? Math.round( ( option.count * 100 ) / total ) : 0;
      option.leading = ( option.count > 0 ) && ( option.count === most );
   } );

   return { options: options, total: total, votes: total + ( ( total === 1 ) ? " vote" : " votes" ) };
}

// NOTE: Quick choices for when voting closes (2026-11-03, the poll review: only a full calendar, which ran off the dialog) -
// in an hour, at five today while that is an hour off or more, at nine tomorrow, and in a week; "now" a Date. Each { key, label,
// unix }, an hour and a week rounded up to five minutes.
function poll_close_choices( now )
{
   var seconds = Math.floor( now.getTime( ) / 1000 );

   var at = function( days, hours )
   {
      var when = new Date( now.getTime( ) );

      when.setDate( when.getDate( ) + days );
      when.setHours( hours, 0, 0, 0 );

      return Math.floor( when.getTime( ) / 1000 );
   };

   var rounded = function( later ) { return Math.ceil( ( seconds + later ) / 300 ) * 300; };

   var choices = [ { key: "hour", label: "In 1 hour", unix: rounded( 3600 ) } ];

   if( at( 0, 17 ) - seconds >= 3600 )
      choices.push( { key: "today", label: "Today 17:00", unix: at( 0, 17 ) } );

   choices.push( { key: "tomorrow", label: "Tomorrow 9:00", unix: at( 1, 9 ) } );
   choices.push( { key: "week", label: "In a week", unix: rounded( 7 * 86400 ) } );

   return choices;
}

// NOTE: How long until "seconds" from now, in words - "40 minutes", "3 hours 40 minutes", "2 days 5 hours", "9 days".
function duration_text( seconds )
{
   var minutes = Math.max( 1, Math.round( seconds / 60 ) );
   var plural = function( n, unit ) { return n + " " + unit + ( ( n === 1 ) ? "" : "s" ); };

   if( minutes < 60 )
      return plural( minutes, "minute" );

   var hours = Math.floor( minutes / 60 );

   if( hours < 24 )
      return plural( hours, "hour" ) + ( ( minutes % 60 ) ? " " + plural( minutes % 60, "minute" ) : "" );

   var days = Math.floor( hours / 24 );

   return plural( days, "day" ) + ( ( ( days < 3 ) && ( hours % 24 ) ) ? " " + plural( hours % 24, "hour" ) : "" );
}

// NOTE: When voting closes, said under the choices - "Closes today 17:00 - in 3 hours 40 minutes".
function poll_close_said( unix, now )
{
   var left = unix - Math.floor( now.getTime( ) / 1000 );

   return ( left <= 0 ) ? "That time has passed - choose a later one." : room_close_label( unix, now ) + " - in " + duration_text( left );
}

// NOTE: A poll's line under its options (the poll review: nothing said how long was left, or how many had voted) - "4 of 6 have
// voted · closes in 3 hours 40 minutes", "voting has closed" once it has. "voters" - those who can vote, 0 if not known.
function poll_status_text( total, voters, closes, now )
{
   var voted = ( voters > 0 ) ? total + " of " + voters + ( ( total === 1 ) ? " has voted" : " have voted" )
    : total + ( ( total === 1 ) ? " vote" : " votes" );

   if( !closes )
      return voted;

   var left = closes - Math.floor( now.getTime( ) / 1000 );

   return voted + " · " + ( ( left <= 0 ) ? "voting has closed" : "closes in " + duration_text( left ) );
}

// NOTE: What a poll's room says in place of its message box (the poll review, 2026-11-03: a disabled box saying the room takes
// reactions only) - "until" when voting closes ("today 17:00"), "mine" the option voted for or "", "owner" whether it is theirs.
function poll_bar_text( until, mine, owner )
{
   var open = "Voting is open" + ( until ? " until " + until : "" );

   if( owner )
      return open + " - as its owner you can't vote.";

   if( mine )
      return "You voted for " + mine + " - choose it again to take your vote back, or another to change it.";

   return open + " - choose an option above.";
}

// NOTE: A room's name made from a poll's question (the poll review, 2026-11-03: a poll and its room in one step) - only what a
// room's name may have ("is_valid_room_name( )"), cut at a word to fit, or "" if nothing of it would do.
function poll_room_name( question )
{
   var words = String( question || "" ).replace( /[^-+&()' a-zA-Z0-9]+/g, " " ).replace( /[&(')+-]{2,}/g, " " ).trim( ).split( / +/ );
   var name = "";

   while( ( words.length > 0 ) && !/^[a-zA-Z]/.test( words[ 0 ] ) )
      words.shift( );

   words.some( function( word )
   {
      if( ( name + " " + word ).trim( ).length > 50 )
         return true;

      name = ( name + " " + word ).trim( );

      return false;
   } );

   name = name.replace( /[^)a-zA-Z0-9]+$/, "" );

   return is_valid_room_name( name ) ? name : "";
}

// NOTE: A poll started, said as one notice (the poll review, 2026-11-03: two about the room's settings) - its close ("_:closes set
// to <unix>") and then reactions only, one after the other from its owner, as "started a poll - voting closes ...". "" if "closes"
// is not a close.
function poll_start_notice( closes )
{
   var set = String( closes || "" ).match( /^set to ([0-9]+)$/ );

   return set ? "started a poll - voting closes " + unix_label( Number( set[ 1 ] ) ) : "";
}

// NOTE: A closed poll's outcome - "Most votes" on the one that has them, "A tie between A and B" for more than one, "" with no votes.
function poll_outcome( results )
{
   var leading = results.options.filter( function( option ) { return option.leading; } );

   if( leading.length === 0 )
      return "";

   return ( leading.length === 1 ) ? "Most votes: " + leading[ 0 ].label
    : "A tie between " + name_list( leading.map( function( option ) { return option.label; } ) );
}

// NOTE: The node refusing a message while it handles another (the server's "@irc_lock", "a658ef5b", 2026-10-30) - one at a time, the next
// refused rather than kept waiting; the chat tries it twice more ("watch_timeouts( )").
// The node's own error only - a message's answer brings the room's new messages, and one may say the same words (found by review).
function is_irc_lock_refusal( response )
{
   return is_error_response( response ) && /^Error:\s*Unable to obtain the system IRC lock/.test( response );
}

// NOTE: The node too busy to answer now - its lock held, a script of its own already running or the session's last request not done - which
// says nothing against the session ("signin_resume( )", 2026-12-24).
function is_busy_refusal( response )
{
   return is_irc_lock_refusal( response ) || ( is_error_response( response )
    && /^Error:\s*(Script '[^']*' is busy|Web session is currently busy)/.test( response ) );
}

// NOTE: A new room refused as the node was busy (2026-12-29) - by the script that makes it, which also invites people to it.
function is_room_refused_busy( response )
{
   return is_error_response( response ) && /^Error:\s*Script 'irc_add_room' is busy/.test( response );
}

// NOTE: A room's name taken - which may be by the room just asked for, where the node was too busy to say it was made.
function is_room_name_taken( response )
{
   return is_error_response( response ) && /^Error:\s*Room '.*' already exists/.test( response );
}

// NOTE: The error after the first line of an answer to a new room being asked for, or "" - the room was made, but what came next was not done:
// it being joined, or people being invited.
function error_after_first_line( response )
{
   var lines = String( response || "" ).split( "\n" );

   return ( !is_error_response( lines[ 0 ] ) && is_error_response( lines[ 1 ] ) ) ? lines[ 1 ] : "";
}

// NOTE: People in groups the node will invite at once - all in one invitation, those of a large node are over the size it allows, and none is
// told (found by the suites, 2026-12-30: 257 people). Three thousand characters, and names of up to twelve.
const c_invited_at_once = 40;

function invite_groups( names )
{
   var groups = [ ];

   for( var i = 0; i < names.length; i += c_invited_at_once )
      groups.push( names.slice( i, i + c_invited_at_once ) );

   return groups;
}

// NOTE: Someone invited to a room again - the node's own words, for one it takes as invited already.
function is_already_invited( response )
{
   return is_error_response( response ) && /^Error:\s*Invalid attempt to invite /.test( response );
}

// NOTE: What a request refused as the node was busy leaves to do (2026-12-29) - "again" where nothing was done, so asking once more is safe,
// "sent" where a message had gone in, or a room been changed or left, and only what follows it was refused (said as not sent, it was sent
// twice), or "". By the script the node runs first for each - "irc_send_message" for a message, "irc_add_room" for a change, "irc_join" to
// leave - as a change, once made, is told to the room by "irc_send_message". What is only new since the last read is not asked for again -
// the next poll does.
// The lock can refuse either the change or the telling, so a room is not changed or left again for that (found by review, 2026-12-30: left
// twice, someone could not be invited back; its close time set twice, it was opened again). People are invited again whose invitation was
// not sent (2026-12-31) - the node takes them as invited only once it has been.
function busy_refusal_next( response, method, url )
{
   var next = "";

   if( is_busy_refusal( response ) && /\/messages\/\d{7}/.test( url ) && !/\/messages\/0000000/.test( url ) )
   {
      if( method === "POST" )
      {
         if( is_irc_lock_refusal( response ) || /^Error:\s*Script 'irc_send_message'/.test( response ) )
            next = "again";
         else if( /^Error:\s*Script 'irc_(join|fetch_messages)'/.test( response ) )
            next = "sent";
      }
      else if( method === "PATCH" )
      {
         var is_invite = /options=for(=|%3D)/.test( url );

         if( is_invite || is_room_refused_busy( response ) )
            next = "again";
         else if( /^Error:\s*Script 'irc_send_message'/.test( response ) )
            next = "sent";
      }
      else if( method === "DELETE" )
      {
         if( /^Error:\s*Script 'irc_join'/.test( response ) )
            next = "again";
         else if( /^Error:\s*Script 'irc_send_message'/.test( response ) )
            next = "sent";
      }
      else if( ( method === "GET" ) && !/from(=|%3D)(@|%40)[1-9]/.test( url ) )
         next = "again";
   }

   return next;
}

// NOTE: The session gone from the node - it restarted, or this device was signed out from another (2026-12-25). A wrong password's refusal
// says the same, so only for an answer to a session's own request.
function is_session_over( response )
{
   return is_error_response( response ) && /^Error:\s*(This web session is not valid|No current session exists)/.test( response );
}

// NOTE: How long until a lost node is tried again, by how many times it has been - every five seconds for the first minute, then less
// often, to every thirty.
function reconnect_wait_ms( tries )
{
   return Math.min( 30000, 5000 * Math.pow( 2, Math.floor( Math.max( 0, tries || 0 ) / 12 ) ) );
}

// NOTE: When the node started by this device's clock, from "/uptime" ("2d 10h 4m 29s") - 0 if that isn't what it said.
function node_started_at( uptime, now )
{
   var units = { w: 604800, d: 86400, h: 3600, m: 60, s: 1 };
   var text = String( uptime || "" ).trim( );

   if( !/^([0-9]+[wdhms] ?)+$/.test( text ) )
      return 0;

   return now - 1000 * text.split( " " ).reduce( function( sum, part ) { return sum + parseInt( part, 10 ) * units[ part.slice( -1 ) ]; }, 0 );
}

// NOTE: The account last signed in on this device, as kept ("signin_last_account( )") - { pin, out }, "out" once signed out of by its
// user, or null.
function parse_last_account( stored )
{
   try
   {
      var value = JSON.parse( stored );

      return ( value && /^[0-9]{5}$/.test( value.pin ) ) ? { pin: String( value.pin ), out: ( value.out === true ) } : null;
   }
   catch( e )
   {
      return null;
   }
}

// NOTE: How a message is drawn, but for its reactions (drawn on their own) - so a room read whole again redraws only a message
// someone has edited or deleted since (2026-10-29: a poll brings only new messages).
function message_state( entry )
{
   return ( entry.edited ? "*" : "" ) + ( entry.deleted ? "-" : "" ) + ( entry.pinned ? "!" : "" ) + " " + ( entry.text || "" );
}

// NOTE: Only someone else's ordinary message, not deleted, nor a system line. One for some only too (2026-11-05) - the node gives
// its reactions only with it, so only those it is for see them ("private_react_probe.js": a third member saw neither). Not one between
// two as a direct message is (2026-11-06: a room key's note or receipt - neither edited nor reacted to).
function can_react( entry, me )
{
   return !!entry && ( entry.kind === c_kind_chat ) && ( me !== "" ) && ( entry.sender !== me ) && !entry.deleted && !entry.pair;
}

// NOTE: New messages added to those already held, as a read without "from" returns only what
// is new. Keyed on the unique with the sender and what was said, since a private copy and its
// receipt share a unique - and an entry already held is not taken twice.
function merge_new_messages( held, fresh )
{
   function key( m ) { return m.unique + " " + ( m.sender || "" ) + " " + ( m.text || "" ); }

   var seen = { };

   ( held || [ ] ).forEach( function( m ) { seen[ key( m ) ] = true; } );

   return ( held || [ ] ).concat( ( fresh || [ ] ).filter( function( m ) { return !seen[ key( m ) ]; } ) );
}

// NOTE: When a read of only what is new is not enough, and the Admin room must be read whole
// ("from=0") - suggested 2026-09-27. Two cases:
//
//   - nothing new came back, though its message count moved - something else on this device
//     (the console, another tab) read it first and moved the server's "new" point past it
//   - anything about invitations came back - an answered invitation is rewritten in place,
//     as ":ignore", which a read of only what is new never returns
//
// Announcements, the everyday case, are new lines and take the cheap read.
const c_invitation_verbs = [ "invite", "ignore", "reject", "joined", "remove" ];

function needs_full_read( fresh )
{
   // NOTE: Not the pinned - they come with every read, so say nothing of what is new (found by review, 2026-10-14: one
   // pinned announcement and nothing new never looked empty again).
   fresh = ( fresh || [ ] ).filter( function( m ) { return !m.pinned; } );

   if( fresh.length === 0 )
      return true;

   return fresh.some( function( m ) { return m.event && ( c_invitation_verbs.indexOf( m.event.verb ) >= 0 ); } );
}

// NOTE: The "posts" option for a room's messages PATCH - who may post. The server takes only
// "ANY", "OWN", "NONE" or "REACT", in capitals ("Unknown room posts value 'own'" otherwise), from
// the owner or admin, and never for the Admin room. "" for anything else.
function posts_request_value( posts )
{
   var value = String( posts || "" ).toLowerCase( );

   if( [ c_posts_any, c_posts_own, c_posts_none, c_posts_react ].indexOf( value ) < 0 )
      return "";

   return value.toUpperCase( );
}

// NOTE: Whether this user may change who posts in a room.
function can_change_posting( room, entry, username, is_admin )
{
   if( !entry || is_entrance_room( room ) || is_reserved_room( room ) )
      return false;

   return is_admin || ( ( entry.owner || "" ) === username );
}

// NOTE: Whether this user may set or bring forward a room's close time - its owner or admin, as for posting, but not for
// General (the server refuses "This room may not be closed.") nor a direct message ("A private messages room may not be
// changed."), and not once it has closed.
function can_close_room( room, entry, username, is_admin, is_dm, p_now )
{
   if( is_dm || ( room === c_starting_room ) || !can_change_posting( room, entry, username, is_admin ) )
      return false;

   return room_close_state( entry.closes, p_now ) !== c_room_closed;
}

// NOTE: How long a room's messages last (2026-12-14: "expiry=<seconds>", 0 for always) - its owner or admin, as for posting, but not
// for a direct message ("A private messages room may not be changed.") nor once it has closed ("This room has been closed.").
function can_change_expiry( room, entry, username, is_admin, is_dm, p_now )
{
   // NOTE: In a direct message the node lets either of its two change it, and nothing else (2026-12-15) - one made by the
   // chat in an ordinary room ("server" false) stays its owner's, as the node sees an ordinary room.
   var dm = is_dm && entry ? parse_dm_name( entry.name ) : null;

   if( dm && dm.server )
   {
      if( dm.people.indexOf( username ) < 0 )
         return false;
   }
   else if( is_dm || !can_change_posting( room, entry, username, is_admin ) )
      return false;

   return room_close_state( entry.closes, p_now ) !== c_room_closed;
}

// NOTE: "Never" or how long - "After 1 day".
function expiry_label( seconds )
{
   return ( seconds > 0 ) ? "After " + duration_text( seconds ) : "Never";
}

// NOTE: The owner's choices, shortest first - and the room's own if it is none of them (set from the console, say).
function expiry_choices( current )
{
   var choices = [ 0, 3600, 86400, 7 * 86400, 30 * 86400 ];

   if( ( current > 0 ) && ( choices.indexOf( current ) < 0 ) )
   {
      choices.push( current );
      choices.sort( function( lhs, rhs ) { return lhs - rhs; } );
   }

   return choices.map( function( seconds ) { return { seconds: seconds, label: expiry_label( seconds ) }; } );
}

// NOTE: Whether a message has expired - as the node decides it ("irc_fetch_messages.cin"): unpinned, and its unique (when it was first
// posted, so not moved by an edit) before now less the expiry. "now" is Unix seconds.
function is_expired( unique, expiry, pinned, now )
{
   if( pinned || !( expiry > 0 ) || !/^[0-9]{13,}$/.test( String( unique || "" ) ) )
      return false;

   return Number( unique ) < ( now - expiry ) * 1000;
}

// NOTE: Whether a room's unread messages, "unread" of them by the entrance, are not all in what was read on opening it (2026-12-23) - the
// entrance counts those that have expired, which a read leaves out. The oldest expire first, so any missing is one more than were read;
// a pinned one never expires, and may be an old one, so isn't counted.
function expired_missing( messages, unread )
{
   return ( unread > 0 ) && ( ( messages || [ ] ).filter( function( message ) { return !message.pinned; } ).length < unread );
}

// NOTE: Those of "messages" said by "at" (ms) - what the entrance could have counted when it was read then. One said since would stand in
// for one that expired, and neither be shown (found by review).
function said_by( messages, at )
{
   return ( messages || [ ] ).filter( function( message ) { return Math.floor( Number( message.unique ) / 1000 ) <= Math.floor( at / 1000 ); } );
}

// NOTE: The uniques of the unread messages that have expired, from a read that leaves the expiry aside ("from=2") - of the last "unread".
// Those read before they expired are left out, as is one said since.
function expired_unread( messages, unread, expiry, now )
{
   if( !( unread > 0 ) )
      return [ ];

   return in_time_order( messages || [ ] ).slice( -unread ).filter( function( message )
   {
      return is_expired( message.unique, expiry, message.pinned, now );
   } ).map( function( message ) { return message.unique; } );
}

// NOTE: The line above a day's messages - and above those of it that have expired, apart from the rest of that day's.
function day_line( unique, expired, p_now )
{
   var day = day_label( unique, p_now );

   return expired ? ( "Expired" + ( ( day === "" ) ? "" : " \u00B7 " + day ) ) : day;
}

// NOTE: Who may be invited to a room or asked to vote in a new poll - everyone known but its maker, and never admin (2026-12-06: the
// admin account is kept for setting up accounts and keys, not for taking part - General and the Admin room are its only rooms).
function invitable_names( users, username )
{
   return ( users || [ ] ).map( function( person ) { return String( ( person && person.name ) || "" ); } ).filter( function( name )
   {
      return ( name !== "" ) && ( name !== username ) && ( name !== "admin" );
   } );
}

// NOTE: Those invited, for the node ("for=") - with where they are to read the room from (2026-12-11: "<start>#<names>", the node
// copying what was said from then on to each as they join): a new room's whole ("0"), or an open room's from the next message - so
// what is said between the invitation and joining, a poll's first among it, is not missed. No start, no prefix.
function invitees_option( names, start )
{
   var list = ( names || [ ] ).join( "," );

   return ( ( start === "" ) || ( start === undefined ) || ( start === null ) ) ? list : ( String( start ) + "#" + list );
}

// NOTE: Whether this user may start another poll in a poll's room once its voting has closed (2026-12-03) - the node opens a closed
// room again when its close is set again to the time it closed ("@irc_prior_<room>"). Its owner or admin, in a room that took
// reactions only (a poll's) and has closed.
function can_poll_again( room, entry, username, is_admin, is_dm, p_now )
{
   if( is_dm || ( room === c_starting_room ) || !can_change_posting( room, entry, username, is_admin ) )
      return false;

   return ( entry.posts === c_posts_react ) && ( room_close_state( entry.closes, p_now ) === c_room_closed );
}

// NOTE: The notice of a room opened again - its close ("_:closes set to <unix>") set to a time no later than the notice itself,
// which the node allows only for that (a close is otherwise in the future). "unique" the notice's own.
function is_reopen_notice( detail, unique )
{
   var set = String( detail || "" ).match( /^set to ([0-9]+)$/ );

   return !!set && ( ( Number( set[ 1 ] ) * 1000 ) <= Number( unique || 0 ) );
}

// NOTE: Which of a room's polls is open to votes - the newest (2026-12-03: one poll after another in a room, the node refusing votes
// on any before it opened again) - by their uniques; "" if none.
function live_poll( uniques )
{
   return ( uniques || [ ] ).reduce( function( newest, unique )
   {
      return ( Number( unique ) > Number( newest || 0 ) ) ? String( unique ) : newest;
   }, "" );
}

// NOTE: A vote refused - said plainly for one on a poll that has closed (the node's "Reactions must be to messages after prior
// close time."), else as the node said it.
function reaction_refused_text( response )
{
   var said = error_text( response );

   return /^Reactions must be to messages after prior close time/.test( said ) ? "Voting on that poll has closed." : said;
}

// NOTE: Whether this user may leave a room (2026-10-12: "I can't seem to find any UI to leave a room"). Not the
// entrance, nor the Admin room - it carries every invitation - nor a room they own: leaving your own room is
// probably wrong, and it would be left with nobody to look after it. General can be left since the server's change of 2026-10-12.
function can_leave_room( room, entry, username )
{
   if( !entry || is_entrance_room( room ) || is_reserved_room( room ) )
      return false;

   return ( entry.owner || "" ) !== username;
}

// NOTE: Who this user has already invited to a room, from the ":issued" receipts the
// server posts to their Admin room. The server accepts a duplicate invitation
// without complaint, and the invitee just gets a second notice carrying the same token,
// so the picker uses this to stop it being sent again.
//
// Only receipts addressed to the viewer are visible, so this knows about invitations this
// user sent - not ones another owner or the administrator sent to the same person.
function invited_to_room( messages, room )
{
   var names = { };

   for( var i = 0; i < ( messages || [ ] ).length; i++ )
   {
      var event = messages[ i ].event;

      if( !event || ( event.verb !== "issued" ) || ( event.issued_kind !== "invite" ) )
         continue;

      if( event.room !== room )
         continue;

      ( event.recipients || [ ] ).forEach( function( name )
      {
         if( name )
            names[ name ] = true;
      } );
   }

   return names;
}

// NOTE: The session handover on the "test_web_channel" BroadcastChannel is a string whose
// receivers - ours and the harness's - test for ":" first, then "-", then "=". The
// credentials message is "<viewer>=<field>,<field>,...", so a field containing "-" or ":"
// is read as a different message type and silently dropped. A username like "tester-1"
// did exactly that, and the console showed nothing but its own device (ISS-016).
//
// Any field that can hold free text is therefore encoded so that none of ":", "-", "="
// or "," survive. encodeURIComponent covers the last three but leaves "-" alone, hence the
// extra replace.
// NOTE: The invitations still waiting to be taken up, from the messages in the reserved room.
// An invitation is a private ":invite room <room>-<token> <name>" message to the invitee, sent
// by the inviter. One is pending until its room appears among the user's own rooms - which
// is also what clears it, with no state to keep. The server accepts the same invitation
// twice (ISS-017), so there is one entry per room, and the latest supplies its details.
// Newest first.
// NOTE: The rooms whose invitation this user has declined - from their own ":reject (invite
// for <room> was rejected)". Only their own: someone else's decline of the same room must not
// answer this user's invitation. A decline is final - the server refuses to invite them again.
function declined_rooms( messages, me )
{
   var declined = { };

   ( messages || [ ] ).forEach( function( message )
   {
      if( message && message.event && ( message.event.verb === "reject" ) && message.event.room
       && me && ( message.sender === me ) )
         declined[ message.event.room ] = true;
   } );

   return declined;
}

// NOTE: "me" lets a declined invitation drop out even when the server has not rewritten it as
// ":ignore" - which it stopped doing on 2026-09-28 (ISS-028). Joined rooms drop out as before.
function pending_invitations( messages, rooms, me )
{
   var joined = declined_rooms( messages, me );

   ( rooms || [ ] ).forEach( function( entry ) { joined[ entry.room ] = true; } );

   var latest = { };

   ( messages || [ ] ).forEach( function( message )
   {
      if( !message || ( message.kind !== c_kind_system ) || !message.event )
         return;

      var event = message.event;

      if( ( event.verb !== "invite" ) || !event.room || !event.token )
         return;

      if( joined[ event.room ] || is_entrance_room( event.room ) || is_reserved_room( event.room ) )
         return;

      latest[ event.room ] = {
         room: event.room,
         token: event.token,
         name: event.name || event.room,
         inviter: message.sender,
         unique: message.unique
      };
   } );

   var pending = Object.keys( latest ).map( function( room ) { return latest[ room ]; } );

   pending.sort( function( lhs, rhs )
   {
      if( lhs.unique !== rhs.unique )
         return ( lhs.unique > rhs.unique ) ? -1 : 1;

      return ( lhs.room < rhs.room ) ? -1 : ( lhs.room > rhs.room ) ? 1 : 0;
   } );

   return pending;
}

// NOTE: A room event in plain words, after the name of whoever it is about - "joined",
// "left the room" - rather than the server's ":joined" and ":remove". "label" turns a room
// number into what the reader knows it as. An unknown verb still shows its detail, without
// the colon, so a new one from the server is never silently dropped.
function describe_event( event, label )
{
   var name_of = label || function( room ) { return "#" + room; };

   var posting = { any: "anyone", own: "the owner only", none: "nobody - locked", react: "reactions only" };

   switch( event.verb )
   {
      case "joined":
         return "joined";

      case "remove":
         return "left the room";

      case "create":
         return "created " + ( event.name ? event.name + " (#" + event.room + ")" : name_of( event.room ) );

      case "invite":
         return "invited you to " + ( event.name ? event.name + " (#" + event.room + ")" : name_of( event.room ) );

      case "rename":
         return "renamed the room from '" + ( event.from_name || "" ) + "' to '" + ( event.to_name || "" ) + "'";

      case "assign":
      {
         // NOTE: A close before the server's own notice for it (2026-10-31) was posted as one of these - "assign '' to '~<unix>'".
         var old_close = String( event.to_name || "" ).match( /^~([0-9]+)$/ );

         if( old_close && !event.from_name )
            return "set the room to close " + unix_label( Number( old_close[ 1 ] ) );

         return "handed the room from '" + ( event.from_name || "" ) + "' to '" + ( event.to_name || "" ) + "'";
      }

      // NOTE: "_:closes set to <unix>" (2026-10-31).
      case "closes":
      {
         var closes = String( event.detail || "" ).match( /^set to ([0-9]+)$/ );

         if( closes )
            return "set the room to close " + unix_label( Number( closes[ 1 ] ) );

         break;
      }

      // NOTE: "_:expiry set to <seconds>" (2026-12-14), 0 when it is cleared.
      case "expiry":
      {
         var lasts = String( event.detail || "" ).match( /^set to ([0-9]+)$/ );

         if( lasts )
            return ( Number( lasts[ 1 ] ) > 0 ) ? "set messages to expire after " + duration_text( Number( lasts[ 1 ] ) ) : "stopped messages expiring";

         break;
      }

      case "allows":
      {
         var set = String( event.detail || "" ).match( /^set to (\S+)/ );

         if( set )
            return "set who may post to " + ( posting[ set[ 1 ].toLowerCase( ) ] || set[ 1 ] );

         break;
      }

      case "issued":
         if( event.recipients && event.recipients.length )
         {
            if( event.issued_kind === "invite" )
               return "invited " + event.recipients.join( ", " ) + ( event.room ? " to " + name_of( event.room ) : "" );

            if( event.issued_kind === "message" )
               return "sent a private message to " + event.recipients.join( ", " );
         }

         break;

      // NOTE: Only the invitee sees these, and the sender is whoever invited them.
      case "ignore":
         if( event.room )
            return "invited you to " + name_of( event.room ) + " - already answered";

         break;

      case "reject":
         if( event.room )
            return "declined the invitation to " + name_of( event.room );

         break;
   }

   return event.verb + ( event.detail ? " " + event.detail : "" );
}

// NOTE: The rooms shown in the rail. The reserved room - the Admin room - is shown to admin
// only; it still exists for everyone, and is read in the background for invitations.
function visible_rooms( rooms, is_admin )
{
   if( is_admin )
      return ( rooms || [ ] ).slice( );

   return ( rooms || [ ] ).filter( function( entry ) { return !is_reserved_room( entry.room ); } );
}

// NOTE: Direct messages - a prototype, 2026-09-29. A direct message is a room whose members are
// exactly the people in the conversation, one room for each set of people. It is named from
// them - "Private (" and the sorted usernames joined by " + " - so both sides arrive at the same
// name and the chat can find an existing conversation, and show it by the other people's names,
// without reading it. Usernames are 3 to 12 of "a-z", "0-9" and "-", all allowed in a room name.
//
// A group whose names will not fit the 50 character limit cannot be a direct message. It was
// named by a hash of its people, until review found (2026-10-01) that such a name cannot be
// checked - no people in it to find the owner among - and the hash can be worked out by anyone,
// so anyone could make a room that passes for another group's conversation. Two people of any
// length fit, three with short names; a bigger group is an ordinary room until the server knows
// what a direct message is.
//
// "Private (...)" since 2026-10-01, as suggested - it reads better where a room name is
// shown as it is, in the terminal client. The first names, "DM ...", are still read, and a
// conversation is matched by its people, not its exact name, so either form is found.
//
// Since 2026-10-05 a conversation between two people is the server's direct message instead: made
// as "." and the other's name, it is named "/<a>/<b>" by the server - the two names in order - and
// only those two can be in it, nor can it be renamed. A group, which the server does not have yet,
// keeps the prototype's "Private (...)" room. Both forms are read, matched by their people.
const c_dm_prefix = "Private (";
const c_dm_suffix = ")";
const c_dm_prefix_old = "DM ";
const c_dm_separator = " + ";
const c_dm_server_prefix = "/";
const c_dm_create_prefix = ".";
const c_max_room_name = 50;

const c_username_pattern = /^[a-z][-a-z0-9]{1,10}[a-z0-9]$/;

function dm_people( usernames )
{
   var people = [ ];

   ( usernames || [ ] ).forEach( function( name )
   {
      var clean = String( name || "" ).trim( ).toLowerCase( );

      if( ( clean !== "" ) && ( people.indexOf( clean ) < 0 ) )
         people.push( clean );
   } );

   return people.sort( );
}

// NOTE: The room name for a conversation between "usernames" - which include the user. Empty
// when their names will not fit a room name - too big a group to be a direct message.
function dm_room_name( usernames )
{
   var people = dm_people( usernames );

   var name = c_dm_prefix + people.join( c_dm_separator ) + c_dm_suffix;

   return ( name.length <= c_max_room_name ) ? name : "";
}

// NOTE: Whether a room name is a direct message's, and who is in it. Reads the server's "/<a>/<b>"
// ("server" true - the server named it, so it is to be trusted) and the prototype's two forms,
// "Private (...)" and the first, "DM ...". A server name of one person twice is not a conversation.
function parse_dm_name( name )
{
   var text = String( name || "" );

   if( text.indexOf( c_dm_server_prefix ) === 0 )
   {
      var pair = text.substring( c_dm_server_prefix.length ).split( c_dm_server_prefix );

      var server_valid = ( pair.length === 2 ) && ( pair[ 0 ] !== pair[ 1 ] )
       && c_username_pattern.test( pair[ 0 ] ) && c_username_pattern.test( pair[ 1 ] );

      return server_valid ? { people: pair, count: 2, server: true } : null;
   }

   var rest = null;

   if( ( text.indexOf( c_dm_prefix ) === 0 ) && ( text.slice( -1 ) === c_dm_suffix ) )
      rest = text.substring( c_dm_prefix.length, text.length - c_dm_suffix.length );
   else if( text.indexOf( c_dm_prefix_old ) === 0 )
      rest = text.substring( c_dm_prefix_old.length );

   if( rest === null )
      return null;

   var people = rest.split( c_dm_separator );

   var valid = ( people.length >= 2 ) && people.every( function( person ) { return c_username_pattern.test( person ); } );

   return valid ? { people: people, count: people.length, server: false } : null;
}

// NOTE: What starting a conversation with "usernames" - the user among them - sends as the room's
// name: for two people "." and the other's name, which the server makes "/<a>/<b>"; for a group the
// prototype's "Private (...)" name, or "" when it is too big to fit.
function dm_create_text( usernames, me )
{
   var people = dm_people( usernames );

   if( ( people.length === 2 ) && ( people.indexOf( me ) >= 0 ) )
      return c_dm_create_prefix + people.filter( function( person ) { return person !== me; } )[ 0 ];

   return dm_room_name( people );
}

// NOTE: Whether "me" may have a conversation with "person" - 2026-10-05: admin may neither start
// a private room nor be the other person in one, admin being for administration; and a conversation
// with yourself is none. With "person" left out, whether "me" may message anyone at all.
const c_admin_username = "admin";

function dm_allowed( me, person )
{
   if( me === c_admin_username )
      return false;

   if( ( person === undefined ) || ( person === null ) )
      return true;

   return ( person !== c_admin_username ) && ( person !== me );
}

// NOTE: What starting a conversation sends, from "dm_create_text( )"'s name - its people named with it,
// so the one request makes the room and invites them. The server's own room takes a name only when it
// is the one after the dot (2026-10-05, "7c7cc6e7"), and that is the one "dm_create_text( )" gives.
function dm_create_options( name, others )
{
   return "for=" + ( others || [ ] ).join( "," ) + ";text=" + name;
}

// NOTE: The server's refusals when a conversation is started, in plain words - "others" are the
// people it was for. Anything else is passed on as it came.
function dm_create_problem( reply, others )
{
   var text = String( reply || "" ).trim( ).replace( /^Error: /, "" );

   var unknown = /^User '([^']+)' is not known\.$/.exec( text );

   if( unknown !== null )
      return unknown[ 1 ] + " has not signed in yet, so cannot be messaged.";

   var exists = /^Room '([^']+)' already exists\.$/.exec( text );

   if( ( exists !== null ) && ( exists[ 1 ].indexOf( c_dm_server_prefix ) === 0 ) )
      return "You already have a conversation with " + name_list( others || [ ] )
       + " - if it is not in the rail, look for their request, or it may have been declined.";

   // NOTE: A group's "Private (...)" name is shared by everyone on the server, so another room can hold it first.
   if( exists !== null )
      return "This conversation cannot be started - someone else already has a room called “" + exists[ 1 ]
       + "”. Room names are shared by everyone on the server, so a conversation's name can be taken first.";

   return text;
}

// NOTE: Encrypted direct messages (2026-10-25), as the console has them (2026-10-24: "irc.cin" encrypts every message in
// a direct message whose other person's public key it has). The other person in a direct message the server named ("/a/b",
// which the console takes as one), or "" - for any other room, a group, or one "me" is not in.
function dm_other_person( name, me )
{
   var dm = parse_dm_name( name );

   if( ( dm === null ) || !dm.server || ( dm.people.indexOf( me ) < 0 ) )
      return "";

   return dm.people[ 0 ] === me ? dm.people[ 1 ] : dm.people[ 0 ];
}

// NOTE: What the line under a direct message adds about encryption - "keys": whether this browser has your keys (null while
// they are still being read, "unread" if the node's answer could not be read), "theirs": whether you have the other person's
// public key.
function dm_encryption_note( other, keys, theirs )
{
   if( ( other === "" ) || ( keys === null ) )
      return "";

   if( keys === "unread" )
      return "not encrypted - your keys could not be read just now; reload to try again";

   if( !keys )
      return "not encrypted - set up your keys on My account";

   if( !theirs )
      return "not encrypted - add " + other + "'s contact code to Contacts on My account";

   return "encrypted";
}

// NOTE: The same for a group's direct message (2026-10-27: it said nothing, the warning signs the only sign) - with no one
// other person to share a key with, it takes a room key, sent to each of them in an encrypted direct message. "keyed": whether
// this browser has one for it.
function group_encryption_note( keys, keyed )
{
   if( keys === null )
      return "";

   if( keys === "unread" )
      return "not encrypted - your keys could not be read just now; reload to try again";

   if( !keys )
      return "not encrypted - set up your keys on My account";

   return keyed ? "encrypted with the room key" : "not encrypted - encrypt it in Chat Details";
}

// NOTE: Where a member's room key comes from, for a room without one here (2026-11-02: "If the owner has a room key, they
// can send it to you" did not say where it comes, nor that each needs the other's public key). Since 2026-11-08 it is passed as
// soon as the owner has their contact code, joined or not. "room_owner" its owner's name ("the owner" if not known); "known"
// whether their public key is here.
function member_key_hint( room_owner, known )
{
   var name = String( room_owner || "" ) || "the owner";

   if( !known )
      return "For the room key, you and " + name + " need each other's contact codes";

   return "The room key comes from " + name + " once they have your contact code";
}

// NOTE: The badge at the right of a room's bar and the row at the top of its details (2026-11-02: in the line under the
// name it was too easily missed) - from what "dm_encryption_note( )" or "group_encryption_note( )" said: null for none (the keys
// still being read, or a room that cannot be encrypted), else { locked, label, detail } - "detail" who can read it, or why it is
// not encrypted and what would encrypt it. "others": the other people in a direct message; "kind": "dm", "group" (a group's
// direct message) or "room"; "owner": whether you own the room; "room_owner" and "known" for anyone else ("member_key_hint( )").
function encryption_badge( note, others, kind, owner, room_owner, known )
{
   var value = String( note || "" );

   if( value === "" )
      return null;

   // NOTE: Said briefly (2026-12-15) - the label says whether it is encrypted, so the detail only who can read it, or what would.
   if( value === "encrypted" )
      return { locked: true, label: "Encrypted", detail: "Only you and " + name_list( others || [ ] ) + " can read it." };

   if( value === "encrypted with the room key" )
      return { locked: true, label: "Encrypted", detail: "Only those with the room key can read it." };

   var reason = value.replace( /^not encrypted - /, "" );

   var add = /^add (.+)'s contact code to Contacts on My account$/.exec( reason );

   if( reason === "set up your keys on My account" )
      reason = "set up your keys to encrypt it";
   else if( reason === "your keys could not be read just now; reload to try again" )
      reason = "your keys couldn't be read - reload to try again";
   else if( add !== null )
      reason = "add " + add[ 1 ] + "'s contact code to encrypt it";
   else if( reason === "encrypt it in Chat Details" )
      reason = owner ? "make a room key from the ⋮ menu to encrypt it" : member_key_hint( room_owner, known );

   return { locked: false, label: "Not encrypted", detail: reason.charAt( 0 ).toUpperCase( ) + reason.substring( 1 ) + "." };
}

// NOTE: What would encrypt a conversation, offered in it as a button (2026-11-05: the chat offering set up at a first direct
// message, as a way to My account rather than a second copy of it) - from what "dm_encryption_note( )" or "group_encryption_note( )"
// said. null when nothing on My account would; else { label, section, text } - the button's words, the section of My account it
// opens, and the words of the bar that offers it.
function encryption_action( note )
{
   var value = String( note || "" );

   if( value === "not encrypted - set up your keys on My account" )
      return { label: "Set up your keys", section: "keys", text: "Messages here aren't encrypted until your keys are set up on this device." };

   var match = /^not encrypted - add (.+)'s contact code to Contacts on My account$/.exec( value );

   if( match !== null )
      return { label: "Add " + match[ 1 ] + "'s contact code", section: "contacts", text: "Messages with " + match[ 1 ] + " aren't encrypted"
       + " until you have added each other's contact code." };

   return null;
}

// NOTE: A member's state with the room key, for the owner (2026-11-05) - as "chat_owner_send_keys( )" found it.
function member_key_state_text( state )
{
   return {
      has: "has the key",
      passed: "passed the key - not yet accepted",
      needs_codes: "needs each other's contact codes",
      failed: "the key could not be passed - opening the room tries again",
      older: "has an older key",
      none: "doesn't have the key now" }[ state ] || "";
}

// NOTE: The id a member tells the node when they have no key for the room - so one lost (keys restored from an older backup, say) is
// not taken for the one they had, which the node would otherwise go on showing.
const c_no_room_key_id = "00000000";

// NOTE: What a member's room key id says, for the owner (2026-11-11 - the mark of 2026-11-09: each member's id shown on the
// member line, "parse_members( )") - "has" the room's key now, "older" for another, "none" for none, or "" when theirs is not known.
function member_key_by_id( member_key_id, current_id )
{
   if( !member_key_id || !current_id )
      return "";

   if( member_key_id === c_no_room_key_id )
      return "none";

   return ( member_key_id === current_id ) ? "has" : "older";
}

// NOTE: The room key id this browser needs to tell the node, or "" - its key's ("my_id") if the member line does not show it ("me"
// its own entry there, or null); with no key, that it has none, if the line shows one it had.
function key_id_to_tell( me, my_id )
{
   var shown = ( me && me.key_id ) ? me.key_id : "";

   if( my_id !== "" )
      return ( shown !== my_id ) ? my_id : "";

   return ( ( shown !== "" ) && ( shown !== c_no_room_key_id ) ) ? c_no_room_key_id : "";
}

// NOTE: What the dialog to exchange contact codes with "person" says (2026-11-08: members far apart could not meet to scan
// each other's) - "have_theirs" whether their code is here already, "added" whether it has just been added. Sent another way the two
// trust, as the node is never given anyone's public key (2026-11-03).
function contact_exchange_text( person, have_theirs, added )
{
   if( added )
      return person + " is added. Once they have added yours too, room keys pass between you by themselves.";

   var send = "Send yours another way you trust - Signal, email or a call - or show it to them to scan.";

   if( have_theirs )
      return "You have " + person + "'s contact code - they need yours. " + send;

   return "You and " + person + " each need the other's contact code to read what is encrypted between you. " + send
    + " Then paste theirs here.";
}

// NOTE: Said to a room's owner as someone is found in it without their contact code here (2026-11-08) - the way to it. Found
// as they join, or at a sign in long after, so not said as joining. Each of "needed" is { person, room_name }; all of them said in one,
// as the rooms looked through together would otherwise each replace the last.
function owner_codes_needed_text( needed )
{
   if( needed.length === 1 )
      return "To pass " + needed[ 0 ].person + " the key to " + needed[ 0 ].room_name + ", exchange contact codes with them - from Room key in "
       + needed[ 0 ].room_name + ".";

   var people = [ ];
   var rooms = { };

   needed.forEach( function( item )
   {
      if( !rooms.hasOwnProperty( item.person ) )
      {
         people.push( item.person );
         rooms[ item.person ] = [ ];
      }

      rooms[ item.person ].push( item.room_name );
   } );

   return "To pass them room keys, exchange contact codes with " + people.map( function( person )
   {
      return person + " (" + rooms[ person ].join( ", " ) + ")";
   } ).join( ", " ) + " - from Room key in each room.";
}

// NOTE: The owner's plain note to a member without their contact code (2026-11-05) - the room is encrypted, and what its key
// needs; the member's chat knows the room is encrypted by it ("chat_member_keyless( )").
function keyless_note_text( owner )
{
   return "This room is encrypted with a room key - exchange contact codes with " + owner + " to be given it.";
}

// NOTE: Over a member's message box in an encrypted room without its key (2026-11-05) - "known" whether the owner's contact
// code is here, so the key can be passed to them.
function member_keyless_text( room_owner, known )
{
   var name = String( room_owner || "" ) || "the owner";

   if( known )
      return "This room is encrypted. Accept the room key from " + name + " to read it and post here.";

   return "This room is encrypted. To get its key, you and " + name + " need each other's contact codes.";
}

// NOTE: Under an owner's room in the rail - how many of its members are still without its key, as last found ("states", each
// "member_key_state_text( )"'s), or "" for none.
function owner_keyless_text( states )
{
   var waiting = Object.keys( states || { } ).filter( function( name ) { return states[ name ] !== "has"; } ).length;

   if( waiting === 0 )
      return "";

   return ( waiting === 1 ) ? "1 member without the room key" : waiting + " members without the room key";
}

// NOTE: Who a room's key is sent to - each other person once, in order; not "me".
function room_key_recipients( names, me )
{
   return dm_people( names ).filter( function( name ) { return name !== me; } );
}

// NOTE: What sending a room's key to its members came to. Each of "outcomes" is { name, how }: "sent"; "held" - in a direct
// message started for it, sent once they accept; "no_key" - no public key for them, so it could not be sealed; "request" - their
// direct message is to be accepted first; "failed".
function room_key_sent_text( outcomes )
{
   var by = { sent: [ ], held: [ ], no_key: [ ], request: [ ], failed: [ ] };

   ( outcomes || [ ] ).forEach( function( outcome )
   {
      if( by.hasOwnProperty( outcome.how ) )
         by[ outcome.how ].push( outcome.name );
   } );

   var parts = [ ];

   if( by.sent.length > 0 )
      parts.push( "Sent to " + name_list( by.sent ) + "." );

   if( by.held.length > 0 )
      parts.push( "Sent to " + name_list( by.held ) + " once " + ( ( by.held.length === 1 ) ? "they accept" : "each accepts" )
       + " your direct message." );

   if( by.no_key.length > 0 )
      parts.push( "Not sent to " + name_list( by.no_key ) + " - exchange contact codes with " + ( ( by.no_key.length === 1 ) ? "them" : "each" )
       + " first, from Room key." );

   if( by.request.length > 0 )
      parts.push( "Not sent to " + name_list( by.request ) + " - accept " + ( ( by.request.length === 1 ) ? "their direct message" : "their direct messages" )
       + " first." );

   if( by.failed.length > 0 )
      parts.push( "Could not send it to " + name_list( by.failed ) + " - try again." );

   // NOTE: Nobody but the owner yet (Send was pressed before anyone was in it, 2026-11-03, and nothing came of it) -
   // those invited are sent it as they are ("chat_owner_send_keys( )").
   return ( parts.length > 0 ) ? parts.join( " " ) : "No one else is in it yet - each you invite is sent it.";
}

// NOTE: Room keys (2026-10-25) - "irc.cin"'s "k" makes "<room>#<32 hex digits>" to send each member in an encrypted direct
// message, and "r" with it saves it; every message in that room is then sealed with the 32 digits as they are. Not for the
// entrance or reserved rooms, nor a direct message (named "/..."), which uses the other person's public key.
const c_room_key_pattern = /^([0-9]{7})#([0-9a-f]{32}|[0-9a-f]{64})$/;

// NOTE: "k" makes 32 hex digits; the console takes any length as the key, and one key had 64 (2026-10-26) - so 64 too.
const c_room_key_digits = /^([0-9a-f]{32}|[0-9a-f]{64})$/;

// NOTE: A key at the start of a message, anything after it (2026-10-26: "Text: [room#secret] *").
const c_room_key_leading = /^([0-9]{7})#([0-9a-fA-F]{64}|[0-9a-fA-F]{32})(?![0-9a-fA-F])/;

function can_have_room_key( room, name )
{
   return /^[0-9]{7}$/.test( String( room || "" ) ) && !is_entrance_room( room ) && !is_reserved_room( room )
    && ( String( name || "" ).charAt( 0 ) !== "/" );
}

// NOTE: As the console shows it, to be sent and pasted.
function room_key_text( room, key )
{
   return room + "#" + key;
}

// NOTE: A room key given for "room" - as the console shows it ("<room>#<key>") or the key alone, spaces and case aside -
// { key } or { problem } to say.
function parse_room_key( text, room )
{
   // NOTE: The whole message pasted, words after the key - the key taken from its start (2026-10-26).
   var lead = room_key_in_message( text );

   if( lead )
      text = room_key_text( lead.room, lead.key );

   var given = String( text || "" ).replace( /\s+/g, "" ).toLowerCase( );
   var whole = c_room_key_pattern.exec( given );

   if( whole && ( whole[ 1 ] !== room ) )
      return { key: "", problem: "That key is for room #" + whole[ 1 ] + ", not this one (#" + room + ")." };

   var key = whole ? whole[ 2 ] : given;

   if( !c_room_key_digits.test( key ) )
      return { key: "", problem: "A room key is " + room + "# followed by 32 or 64 letters and digits (0-9, a-f) - copy all of it." };

   return { key: key, problem: "" };
}

// NOTE: The key for "room" in the direct message with its owner, as opened here - "opened" oldest first, each { sender, text }:
// the newest from "owner", or "" for none. One this person removed ("removed", each "<room>#<key>", or its "mark_of( )" when one is
// given - the chat keeps only marks: found by review, 2026-11-06) is not taken back by itself (2026-11-02: a member who joined
// and stayed in the room never had it - it was added only as the direct message was drawn).
function owner_room_key( opened, owner, room, removed, mark_of )
{
   var found = "";

   ( opened || [ ] ).forEach( function( message )
   {
      var shared = ( message && ( message.sender === owner ) ) ? room_key_in_message( message.text ) : null;

      if( shared && ( shared.room === room ) )
         found = shared.key;
   } );

   var shared = ( found !== "" ) ? room_key_text( room, found ) : "";

   if( ( found === "" ) || ( ( removed || [ ] ).indexOf( mark_of ? mark_of( shared ) : shared ) >= 0 ) )
      return "";

   return found;
}

// NOTE: A member's receipt for a room's key, sent sealed in their direct message with its owner once the key is added (the idea:
// the message that carried the key deleted once each member has it; 2026-11-05: known by a receipt rather than by its being
// seen, which a browser without the keys also does). "mark" - the key's fingerprint, so a receipt is for that key only.
const c_room_key_receipt = /^Room key for #([0-9]{7}) added \(([0-9a-f]{8})\)\.$/;

function room_key_receipt_text( room, mark )
{
   return "Room key for #" + room + " added (" + mark + ").";
}

// NOTE: A receipt as { room, mark }, or null.
function room_key_receipt( text )
{
   var match = c_room_key_receipt.exec( String( text || "" ).trim( ) );

   return match ? { room: match[ 1 ], mark: match[ 2 ] } : null;
}

// NOTE: Where a member stands with the owner's key for "room" - from their direct message as opened (oldest first, each { sender,
// text, unique }), "mark" the key's fingerprint: "received" - their receipt for it is there, and "remove" the owner's messages that
// carried this key, to delete (one with another key for the room left, perhaps sent by hand since); "sent" - the newest key from
// the owner for the room is this one, waiting to be added; "send" - neither.
function owner_key_delivery( opened, owner, member, room, key, mark )
{
   var received = false;
   var carried = [ ];

   ( opened || [ ] ).forEach( function( message )
   {
      var receipt = ( message.sender === member ) ? room_key_receipt( message.text ) : null;
      var shared = ( message.sender === owner ) ? room_key_in_message( message.text ) : null;

      if( receipt && ( receipt.room === room ) && ( receipt.mark === mark ) )
         received = true;

      if( shared && ( shared.room === room ) && ( shared.key === key ) && message.unique )
         carried.push( message.unique );
   } );

   if( received )
      return { state: "received", remove: carried };

   return { state: ( owner_room_key( opened, owner, room, [ ] ) === key ) ? "sent" : "send", remove: [ ] };
}

// NOTE: Whether a member who already has the room's key ("key", its fingerprint "mark") owes the owner a receipt all the same - a
// note from "owner" there carrying it, and none from "me" naming it (2026-11-07: after a restore from scratch the room's
// history is gone, so the owner passes the key again, and without a receipt counts the member as without it for good).
function member_receipt_due( opened, owner, me, room, key, mark )
{
   var carried = false;
   var answered = false;

   ( opened || [ ] ).forEach( function( message )
   {
      var shared = ( message.sender === owner ) ? room_key_in_message( message.text ) : null;
      var receipt = ( message.sender === me ) ? room_key_receipt( message.text ) : null;

      if( shared && ( shared.room === room ) && ( shared.key === key ) )
         carried = true;

      if( receipt && ( receipt.room === room ) && ( receipt.mark === mark ) )
         answered = true;
   } );

   return carried && !answered;
}

// NOTE: A room's key note or its receipt, opened, in words for the conversation (2026-11-05 - passed in the room as a private
// message, never shown as the key itself): "sender" sent it, "me" is reading it, "other" the one it is to when "me" sent it. "" for
// any other message.
function key_note_text( text, sender, me, other )
{
   var to = String( other || "" ) || "them";

   if( room_key_receipt( text ) !== null )
      return ( sender === me ) ? "Room key added - " + to + " has been told" : sender + " has added the room key";

   if( room_key_in_message( text ) !== null )
      return ( sender === me ) ? "The room key, passed to " + to : "The room key for this room, from " + sender;

   return "";
}

// NOTE: A message that starts with a room key - one shared in an encrypted direct message, perhaps with words after it
// (2026-10-26) - as { room, key }, or null.
function room_key_in_message( text )
{
   // NOTE: Sent in reply to something, it is still one (found by review, 2026-12-31).
   var lead = c_room_key_leading.exec( reply_words( text ).trim( ) );

   return lead ? { room: lead[ 1 ], key: lead[ 2 ].toLowerCase( ) } : null;
}

// NOTE: A message that starts with a room key, the key cut short - its room, and its first and last four digits (2026-10-27:
// not left on the screen for anyone looking over a shoulder). Any other message as it is.
function room_key_masked( text )
{
   var value = String( text || "" ).replace( /^\s+/, "" );
   var lead = c_room_key_leading.exec( value );

   if( !lead )
      return String( text || "" );

   var key = lead[ 2 ].toLowerCase( );

   return lead[ 1 ] + "#" + key.substr( 0, 4 ) + "…" + key.substr( -4 ) + value.substring( lead[ 0 ].length );
}

// NOTE: The people picker ("picker.js", 2026-10-27) - whether a person is shown for what is typed in its search: their
// name holding it, in any case.
function picker_matches( name, query )
{
   var typed = String( query || "" ).trim( ).toLowerCase( );

   return ( typed === "" ) || ( String( name || "" ).toLowerCase( ).indexOf( typed ) >= 0 );
}

// NOTE: Enter in the search, the list narrowed to one person, chooses them (2026-10-27). "shown" - those the search
// shows, each { name, available }; "" unless exactly one, and one who can be chosen.
function picker_enter_choice( shown )
{
   var list = shown || [ ];

   return ( ( list.length === 1 ) && ( list[ 0 ].available !== false ) ) ? String( list[ 0 ].name ) : "";
}

// NOTE: Above the picker's list - how many there are, or how many of them are chosen.
function picker_count_text( chosen, total )
{
   if( chosen === 0 )
      return total + ( ( total === 1 ) ? " person" : " people" );

   return chosen + " chosen of " + total;
}

// NOTE: Whether a message can be sealed - at most 1,000 bytes of it ("ciyam_secure_message.js", as "irc_extra.cin"'s
// "MAX_TO_ENCRYPT" - 500 until commit "21ae2f5f", 2026-10-29).
const c_sealed_most_bytes = 1000;

function sealed_too_long( text )
{
   return new TextEncoder( ).encode( String( text || "" ) ).length > c_sealed_most_bytes;
}

function is_dm_name( name )
{
   return parse_dm_name( name ) !== null;
}

// NOTE: What identifies a conversation whatever form its name takes - its people. Null for a room
// that is not a direct message.
function dm_key( name )
{
   var dm = parse_dm_name( name );

   if( dm === null )
      return null;

   return "people:" + dm.people.slice( ).sort( ).join( "," );
}

// NOTE: How a conversation is shown - the other people, never the room name; each by their display name where known ("displays").
function dm_title( name, me, displays )
{
   var dm = parse_dm_name( name );

   if( dm === null )
      return String( name || "" );

   var others = dm.people.filter( function( person ) { return person !== me; } );

   return ( others.length > 0 ) ? others.map( function( person ) { return person_name( person, displays ); } ).join( ", " ) : "Only you";
}

// NOTE: The conversation with exactly these people, if the user already has one - and only if
// its owner is one of them (see "dm_trusted( )"). Room names are unique across the server, so
// there is at most one; the lowest number is taken should that ever change.
function find_dm_room( rooms, usernames )
{
   var key = dm_key( dm_room_name( usernames ) );

   if( key === null )
      return null;

   var found = null;

   ( rooms || [ ] ).forEach( function( entry )
   {
      if( ( dm_key( entry.name ) === key ) && dm_trusted( entry.name, entry.owner ) && ( ( found === null ) || ( entry.room < found.room ) ) )
         found = entry;
   } );

   return found;
}

// NOTE: What already exists for a conversation with "people" - for the New message list and
// its button. "open" - a conversation; "waiting" - one started here that they have not joined
// ("waiting" names such rooms); "request" - their request to the user; "" - nothing yet.
function dm_existing( people, me, rooms, invitations, waiting )
{
   var everyone = dm_people( ( people || [ ] ).concat( [ me ] ) );

   if( everyone.length < 2 )
      return { kind: "", room: "" };

   var room = find_dm_room( rooms, everyone );

   if( room !== null )
      return { kind: ( ( waiting || [ ] ).indexOf( room.room ) >= 0 ) ? "waiting" : "open", room: room.room };

   var key = dm_key( dm_room_name( everyone ) );

   if( key === null )
      return { kind: "", room: "" };

   var request = ( invitations || [ ] ).filter( function( invite )
   {
      return ( dm_key( invite.name ) === key ) && dm_trusted( invite.name, invite.inviter );
   } )[ 0 ];

   if( request )
      return { kind: "request", room: request.room };

   return { kind: "", room: "" };
}

// NOTE: Who has not joined yet. A member sees nothing posted before they joined, so the first
// message of a new conversation waits until everyone it is for has - their ":joined" notices, or
// their name in the room's member line ("members", from "parse_members( )"), which still has them
// once a long conversation's ":joined" has gone from the queue. Someone only invited is not in it.
function dm_waiting_for( messages, recipients, members )
{
   var joined = { };

   ( messages || [ ] ).forEach( function( message )
   {
      if( message && ( message.kind === c_kind_system ) && message.event && ( message.event.verb === "joined" ) )
         joined[ message.sender ] = true;
   } );

   ( members || [ ] ).forEach( function( member )
   {
      if( member && member.name )
         joined[ member.name ] = true;
   } );

   // NOTE: Someone who joined and has since left ("_:remove") is not waited for either - otherwise,
   // once their ":joined" has gone from the queue, a reload would hold everything for them for good.
   ( messages || [ ] ).forEach( function( message )
   {
      if( message && ( message.kind === c_kind_system ) && message.event && ( message.event.verb === "remove" ) )
         joined[ message.sender ] = true;
   } );

   return ( recipients || [ ] ).filter( function( name ) { return !joined[ name ]; } );
}

// NOTE: What a decline does to a conversation still waiting - "waiting" who it waits for, "outcome"
// from "dm_invite_outcomes( )". Whoever declined is waited for no longer; while anyone else is, what is
// held stays ("keep"). Once nobody is, it is sent if anyone it was for is left - they joined - and
// dropped only when everyone declined (found by review: in a group, one decline after the other had
// joined dropped what was held for the one who joined).
//
// Returns { waiting: [ names ], held: "keep" | "send" | "drop" }.
function dm_after_declines( waiting, outcome )
{
   var declined = ( outcome && outcome.declined ) || [ ];

   var left = ( waiting || [ ] ).filter( function( name ) { return declined.indexOf( name ) < 0; } );

   if( left.length > 0 )
      return { waiting: left, held: "keep" };

   var still = ( ( outcome && outcome.invited ) || [ ] ).filter( function( name ) { return declined.indexOf( name ) < 0; } );

   return { waiting: [ ], held: ( still.length > 0 ) ? "send" : "drop" };
}

// NOTE: What became of the conversations this user started, from the reserved room - kept by the
// server, so it outlasts a reload, as what the chat holds does not. Their own ":issued (invite for
// <room> sent to <names>)" says whom each was for, and an invitee's ":reject (invite for <room> was
// rejected)" that they declined (verified 2026-10-05, "dm_decline_probe.js"). Nothing here says who
// has joined - that is the room's own member line ("dm_waiting_for( )").
//
// Returns { <room>: { invited: [ names ], declined: [ names ] } }, each name once.
function dm_invite_outcomes( messages, me )
{
   var outcomes = { };

   ( messages || [ ] ).forEach( function( message )
   {
      var event = message && message.event;

      if( !event || !event.room || ( event.verb !== "issued" ) || ( event.issued_kind !== "invite" ) || !me || ( message.sender !== me ) )
         return;

      var outcome = outcomes[ event.room ] || ( outcomes[ event.room ] = { invited: [ ], declined: [ ] } );

      ( event.recipients || [ ] ).forEach( function( name )
      {
         if( name && ( name !== me ) && ( outcome.invited.indexOf( name ) < 0 ) )
            outcome.invited.push( name );
      } );
   } );

   // NOTE: Only a decline by someone this user invited counts - it is that invitation it answers.
   ( messages || [ ] ).forEach( function( message )
   {
      var event = message && message.event;

      var outcome = event && ( event.verb === "reject" ) && event.room ? outcomes[ event.room ] : null;

      if( outcome && ( outcome.invited.indexOf( message.sender ) >= 0 ) && ( outcome.declined.indexOf( message.sender ) < 0 ) )
         outcome.declined.push( message.sender );
   } );

   return outcomes;
}

// NOTE: A room's name is set by its owner, so a name alone proves nothing - anyone can call a
// room "DM admin + bob" and invite both, then read what they say (found by review, 2026-09-30).
// So it is taken as a direct message only when "who" - its owner, or the sender of a request -
// is one of the people it names. An owner not yet known is trusted until the listing says who
// it is - joining from a request, whose sender was checked. A server name is trusted as it is: the
// server builds it from the two people, and lets nobody else in.
function dm_trusted( name, who )
{
   var dm = parse_dm_name( name );

   if( dm === null )
      return false;

   if( dm.server || !who )
      return true;

   return dm.people.indexOf( who ) >= 0;
}

// NOTE: Members of a conversation its name leaves out - anyone in the room can read it.
function dm_outsiders( name, members )
{
   var dm = parse_dm_name( name );

   if( dm === null )
      return [ ];

   return ( members || [ ] ).filter( function( member ) { return dm.people.indexOf( member ) < 0; } );
}

// NOTE: "Bob", "Bob and Carol", "Bob, Carol and Dave".
function name_list( names )
{
   var list = names || [ ];

   if( list.length < 2 )
      return list.join( "" );

   return list.slice( 0, -1 ).join( ", " ) + " and " + list[ list.length - 1 ];
}

// NOTE: What a request says - who wants to talk, and who else would be in the conversation.
function dm_request_text( inviter, name, me, displays )
{
   var dm = parse_dm_name( name );
   var who = person_name( inviter, displays );

   if( dm === null )
      return who + " wants to start a conversation with you.";

   var others = dm.people.filter( function( person ) { return ( person !== me ) && ( person !== inviter ); } );

   if( others.length === 0 )
      return who + " wants to message you.";

   return who + " wants to start a conversation with you and " + name_list( others.map( function( person )
    { return person_name( person, displays ); } ) ) + ".";
}

// NOTE: Announcements - a prototype, 2026-09-27. The Admin room is hidden from everyone but
// admin, yet every account is a member of it and the chat already reads it in the background
// for invitations - so admin's ordinary messages there reach every browser, and are shown as
// announcements at the top of each room. The server returns only what was posted after the
// account joined, and only what was meant for it: a message admin sends to named people
// reaches just those people. Room notices (":invite", ":joined") are never announcements.
const c_announcer = "admin";

// NOTE: Dismissed ids are kept per account in "localStorage". Only the newest are kept -
// an old announcement the server no longer returns needs no entry.
const c_max_dismissed = 200;

function pending_announcements( messages, dismissed )
{
   var gone = dismissed || [ ];

   return ( messages || [ ] ).filter( function( message )
   {
      // NOTE: Not a private message between two ("pair") - admin's note with a room key for one person, posted in the same room
      // (found by review, 2026-11-10).
      return message && ( message.kind === c_kind_chat ) && ( message.sender === c_announcer ) && !message.deleted && !message.pair
       && ( gone.indexOf( message.unique ) < 0 );
   } ).sort( function( a, b ) { return Number( b.unique ) - Number( a.unique ); } );
}

// NOTE: A stack of announcements is kept small: past two, only the newest two show and the
// rest wait behind "Show N more". Returns which to show and how many are held back.
const c_announcements_collapsed = 2;

function announcement_stack( list, expanded )
{
   var all = list || [ ];

   if( expanded || ( all.length <= c_announcements_collapsed ) )
      return { shown: all.slice( ), more: 0 };

   return { shown: all.slice( 0, c_announcements_collapsed ), more: all.length - c_announcements_collapsed };
}

// NOTE: Who will see an announcement admin is about to post - for the preview. Admin's own
// name in "for" is only there to keep a copy (ISS-022), so it is left out.
function announcement_audience( recipients, sender )
{
   var others = ( recipients || [ ] ).filter( function( name ) { return name !== sender; } );

   if( others.length === 0 )
      return "Everyone sees this at the top of every room until they dismiss it";

   return "Only " + others.join( ", " ) + " will see this, marked as to them";
}

// NOTE: Anything that is not a list of message ids is treated as nothing dismissed - a
// damaged value then shows announcements again, rather than hiding them for good.
function parse_dismissed( stored )
{
   try
   {
      var value = JSON.parse( stored );

      if( !Array.isArray( value ) )
         return [ ];

      return value.filter( function( id ) { return ( typeof id === "string" ) && /^\d+$/.test( id ); } );
   }
   catch( e )
   {
      return [ ];
   }
}

function add_dismissed( dismissed, unique )
{
   var list = ( dismissed || [ ] ).filter( function( id ) { return id !== unique; } );

   list.push( unique );

   return list.slice( -c_max_dismissed );
}

// NOTE: What the room rail would show as waiting when it is out of sight - on a narrow screen
// it slides away, and this is the count on the button that brings it back. The unread
// messages in the rooms shown there, apart from the one open, and each open invitation.
function unread_elsewhere( rooms, invitations, current_room, is_admin )
{
   var total = ( invitations || [ ] ).length;

   visible_rooms( rooms, is_admin ).forEach( function( entry )
   {
      if( ( entry.room !== current_room ) && ( entry.unread > 0 ) )
         total += entry.unread;
   } );

   return total;
}

// NOTE: A count for a small badge - nothing for none, and capped so it stays small.
function badge_text( count )
{
   if( !( count > 0 ) )
      return "";

   return ( count > 99 ) ? "99+" : String( count );
}

// NOTE: A page's title with what waits in front of it - "(3) CIYAM Chat" - so a tab in the background shows it, as other
// chat apps do (2026-10-12). The badge's own cap; nothing waiting, the title alone.
function page_title( title, count )
{
   var waiting = badge_text( count );

   return ( waiting !== "" ) ? "(" + waiting + ") " + title : title;
}

// NOTE: What a sign in's Remember choice means for securing the password - nothing said where there is no choice.
function sign_in_retain_said( retain )
{
   if( retain === "full" )
      return " - only this once on this device";

   if( ( retain === "none" ) || ( retain === "access" ) )
      return " - remembering the password skips this next time";

   return "";
}

// NOTE: What signing in is doing, as "ciyam.js"'s "report_progress( )" says it (2026-10-25: a progress whilst it is
// hashing, or waiting) - the words, and how far along it is (0 to 1) when that is known, for a bar; null for none. "retain" -
// the sign in's Remember choice, where it has one: "full" keeps the hash, so it is said that this is once on this device, and
// otherwise that remembering the password would skip it (2026-12-03: a typed password took 33 s on a slow phone).
function sign_in_progress( stage, value, retain )
{
   if( stage === "securing" )
   {
      var fraction = Math.max( 0, Math.min( 1, Number( value ) || 0 ) );

      return { text: "Securing your password… " + Math.round( fraction * 100 ) + "%" + sign_in_retain_said( retain ),
       fraction: fraction };
   }

   if( stage === "waiting" )
   {
      var seconds = Math.max( 1, Math.round( Number( value ) || 1 ) );

      return { text: "Checking it another way in " + seconds + ( seconds === 1 ? " second…" : " seconds…" ), fraction: null };
   }

   if( stage === "updating" )
      return { text: "Updating how your password is kept…", fraction: null };

   if( stage === "busy" )
      return { text: "The node is busy - trying again…", fraction: null };

   return { text: "Contacting the server…", fraction: null };
}

// NOTE: The password strength rules from "test_bip39.html", so both pages rate a password
// the same way. Under seven characters is unsatisfactory; otherwise the length is scaled by
// how many kinds of character are used - digits alone count least - and the score banded.
// Level 0 cannot be saved; the rest are allowed, with the rating shown.
//
// Where "zxcvbn.min.js" has been read in (only where a password is chosen - "signin.js"), the rating is instead by how many
// guesses it would take (2026-10-23: "zxcvbn seems like a good option to add to the mix") - what decides how long it
// would last, as every guess costs the same hardening. Under 10^8 is too easy to guess and cannot be saved (at 100,000 rounds
// one graphics card makes about 10,000 guesses a second, so hours); each band after a hundred times harder, to Very Strong
// past 10^14; with zxcvbn's own warning ("This is a top-100 common password") where it has one. These rules stay as they
// were until it is read in, and for "test_bip39.html", which keeps them.
const c_password_min_length = 7;

const c_password_guess_ratings = [
   { level: 0, min: 0, text: "Too easy to guess" },
   { level: 1, min: 8, text: "Weak" },
   { level: 2, min: 10, text: "Moderate" },
   { level: 3, min: 12, text: "Strong" },
   { level: 4, min: 14, text: "Very Strong" }
];

const c_password_ratings = [
   { level: 1, min: 0, text: "Weak" },
   { level: 2, min: 24, text: "Moderate" },
   { level: 3, min: 48, text: "Strong" },
   { level: 4, min: 80, text: "Very Strong" }
];

// NOTE: "inputs" - what zxcvbn should count as easily guessed for this account: its PIN, its username.
function password_strength( password, inputs )
{
   var text = String( password || "" );

   if( text.length === 0 )
      return { level: -1, text: "" };

   if( text.length < c_password_min_length )
      return { level: 0, text: "Unsatisfactory" };

   if( typeof zxcvbn === "function" )
      return password_strength_by_guesses( zxcvbn( text, ( inputs || [ ] ).map( String ) ) );

   var has_digits = /[0-9]/.test( text );
   var has_lower = /[a-z]/.test( text );
   var has_upper = /[A-Z]/.test( text );
   var has_special = /[^A-Za-z0-9]/.test( text );

   var kinds = ( has_digits ? 1 : 0 ) + ( has_lower ? 1 : 0 ) + ( has_upper ? 1 : 0 ) + ( has_special ? 1 : 0 );

   var multiplier = 7;

   if( kinds === 1 )
      multiplier = has_digits ? 1 : 2;
   else if( kinds === 2 )
      multiplier = has_digits ? 3 : 4;
   else if( kinds === 3 )
      multiplier = has_digits ? 5 : 6;

   var score = text.length * multiplier;

   var rating = c_password_ratings[ 0 ];

   for( var i = 1; i < c_password_ratings.length; i++ )
   {
      if( score >= c_password_ratings[ i ].min )
         rating = c_password_ratings[ i ];
   }

   return { level: rating.level, text: rating.text };
}

// NOTE: A rating from zxcvbn's estimate - its "guesses_log10", banded - and its warning, if it has one, after it.
function password_strength_by_guesses( estimate )
{
   var log10 = Number( ( estimate || { } ).guesses_log10 ) || 0;
   var warning = String( ( ( estimate || { } ).feedback || { } ).warning || "" );

   var rating = c_password_guess_ratings[ 0 ];

   for( var i = 1; i < c_password_guess_ratings.length; i++ )
   {
      if( log10 >= c_password_guess_ratings[ i ].min )
         rating = c_password_guess_ratings[ i ];
   }

   if( warning !== "" )
      warning = warning.charAt( 0 ).toLowerCase( ) + warning.slice( 1 );

   return { level: rating.level, text: rating.text + ( warning !== "" ? " - " + warning : "" ) };
}

// NOTE: Why a password cannot be saved, from its rating - too short, or (rated by zxcvbn) too easy to guess.
function password_refusal( strength )
{
   if( ( strength || { } ).text === "Unsatisfactory" )
      return "Choose a password of at least 7 characters.";

   return "That password is too easy to guess - choose a longer one, or Suggest one.";
}

// NOTE: A passphrase to offer (2026-10-23: "a suggested passphrase of five words seems like a good idea") - "count"
// words from the BIP39 list, each picked by eleven bits of a random 16-bit value ("random"), as the list is 2048 words, so
// none is likelier than another: five are 55 bits. Joined by "-", which reads well and types anywhere.
function suggested_passphrase( words, random, count )
{
   var list = words || [ ];
   var picked = [ ];

   if( list.length !== 2048 )
      return "";

   for( var i = 0; i < ( count || 5 ); i++ )
      picked.push( list[ Number( random[ i ] ) & 0x7ff ] );

   return picked.join( "-" );
}

// NOTE: The letter shown in place of an avatar - the first character of the username, or of
// the PIN for an account that has no username.
function user_initial( name )
{
   var text = String( name || "" ).trim( );

   return ( text === "" ) ? "?" : text.charAt( 0 ).toUpperCase( );
}

// NOTE: A sign in error in plain words. The server's "connect" says "invalid or missing connect status"
// when the server's answer to signing in was not a session status (ISS-029); every other error
// is already a sentence and is shown as it is.
const c_connect_status_error = "invalid or missing connect status";

// NOTE: A locked node lets people sign in (ISS-056, commit "1ccd62ee": a stray "x" in "web_session.cin" had refused every
// one), so its refusals are the node's own words like any other - "unable to start a web session" is a session that did
// not start, and nothing to do with the lock (a node waiting on its chat refuses so too, 2026-10-13).
function sign_in_error_text( error )
{
   var text = String( error || "" );

   if( text === c_connect_status_error )
      return "The server's answer to signing in was not what was expected. Please try again.";

   if( is_blocked_device_error( text ) )
      return c_sign_in_blocked;

   if( is_no_session_error( text ) )
      return c_sign_in_no_session;

   // NOTE: The node's own words, without its "Error: " - the panel says it is one (2026-10-10).
   return text.replace( /^Error:\s*/, "" );
}

// NOTE: Recovering a node with the twelve words written down when it was set up (2026-10-09: how the UI must do
// it when a PIN and password cannot be given) - offered by the shared sign in in every part of the node ("signin.js",
// 2026-10-10; Home's alone before). The words become the node's entropy in the page - the BIP39 library, which also
// says whether they fit together (their checksum); these say what else is wrong with them, in words.
const c_recovery_words = 12;

const c_recovery_words_mismatched = "These twelve words don't fit together - check each word, and that they are in order.";

// NOTE: The words as typed or pasted - into one box or across them, with spaces, commas, line breaks or numbers
// ("1. taxi 2. act") between - in lower case, anything else dropped.
function recovery_words( text )
{
   return String( text || "" ).toLowerCase( ).split( /[^a-z]+/ ).filter( function( word ) { return word !== ""; } );
}

// NOTE: "" when there are twelve and each is one of the words; else what is wrong. An unknown word is said before a
// count, since a misspelling is the likelier slip.
function recovery_words_problem( words, wordlist )
{
   var list = words || [ ];

   if( list.length === 0 )
      return "Type or paste your twelve words.";

   var unknown = list.filter( function( word ) { return ( wordlist || [ ] ).indexOf( word ) < 0; } );

   if( unknown.length > 0 )
      return "\"" + unknown[ 0 ] + "\" isn't one of the words - check its spelling.";

   if( list.length !== c_recovery_words )
      return "That's " + list.length + ( list.length === 1 ? " word" : " words" ) + " - there are twelve.";

   return "";
}

// NOTE: The words a box offers as it is typed in - those starting with what is typed, as an autocomplete does
// (2026-10-10: the browser's own list matched anywhere in a word), at most "limit". None once the word is whole and the
// only one, or for nothing typed.
function word_completions( typed, wordlist, limit )
{
   var prefix = String( typed || "" ).trim( ).toLowerCase( );

   if( ( prefix === "" ) || /[^a-z]/.test( prefix ) )
      return [ ];

   var matches = ( wordlist || [ ] ).filter( function( word ) { return word.indexOf( prefix ) === 0; } );

   if( ( matches.length === 1 ) && ( matches[ 0 ] === prefix ) )
      return [ ];

   return matches.slice( 0, ( limit > 0 ) ? limit : 6 );
}

// NOTE: The word a twelve words field offers for what is typed, as "test_bip39.html" does - the word itself when it is one
// ("act", though "action" starts with it too), otherwise the first that starts with it; "" for none, or nothing typed.
function word_first_match( typed, wordlist )
{
   var prefix = String( typed || "" ).toLowerCase( );

   if( ( prefix === "" ) || /[^a-z]/.test( prefix ) )
      return "";

   var list = wordlist || [ ];

   if( list.indexOf( prefix ) >= 0 )
      return prefix;

   for( var i = 0; i < list.length; i++ )
   {
      if( list[ i ].indexOf( prefix ) === 0 )
         return list[ i ];
   }

   return "";
}

// NOTE: A twelve words field as it is drawn ("words_entry.js") - its text in pieces, exactly as typed: the words, each marked
// "unknown" when it is not one of the list; the spaces between; and the last, if still being typed, "typing" while some word
// starts with it - with "rest" what that word adds. With no list (not read in yet) nothing is marked.
function words_entry_state( value, wordlist )
{
   var list = wordlist || [ ];
   var parts = String( value || "" ).split( /(\s+)/ );

   var pieces = [ ];
   var rest = "";

   parts.forEach( function( part, i )
   {
      if( part === "" )
         return;

      // NOTE: Split on a captured pattern - the spaces between are at the odd places.
      if( ( i % 2 ) === 1 )
      {
         pieces.push( { text: part, kind: "space" } );

         return;
      }

      if( i === parts.length - 1 )
      {
         var match = word_first_match( part, list );

         pieces.push( { text: part, kind: ( ( match !== "" ) || ( list.length === 0 ) ) ? "typing" : "unknown" } );

         if( match.length > part.length )
            rest = match.substring( part.length );
      }
      else
         pieces.push( { text: part, kind: ( ( list.length === 0 ) || ( list.indexOf( part.toLowerCase( ) ) >= 0 ) ) ? "word" : "unknown" } );
   } );

   return { pieces: pieces, rest: rest };
}

// NOTE: A space typed after part of a word takes the word offered for it - a phone's keyboard sends the text with no key to
// catch, so it is done from the text. Line breaks are spaces. Anything else is left as it is.
function words_entry_complete( value, wordlist )
{
   var text = String( value || "" ).replace( /[\r\n]+/g, " " );

   var typed = text.match( /^([\s\S]*?)(\S+) $/ );

   if( typed === null )
      return text;

   var match = word_first_match( typed[ 2 ], wordlist );

   if( ( match === "" ) || ( match === typed[ 2 ].toLowerCase( ) ) )
      return text;

   return typed[ 1 ] + match + " ";
}

// NOTE: The recovery cards' words - for a locked node (the sign in's "Can't sign in?"), or, "fresh", for a node not set up
// that takes the place of one lost, failed or moved (2026-10-13: setting up's "Recover a node from its twelve
// words"). There nothing can check the words - any twelve that fit together make a node - hence "caution"; and the
// identity comes back, not the data.
// NOTE: "own" - a person's own password reset with the words their keys were made from (2026-11-22: no need to ask their
// administrator), the words' step asking their PIN too, and the password's step a new password for them alone.
function recovery_texts( fresh, own )
{
   var node_password = { password_heading: "A new master password",
    password_lede: "It takes the place of the old one - admin's password, and what unlocks the node after a restart.",
    password_label: "New master password", submit: "Recover the node" };

   if( own )
   {
      return { heading: "Reset your password",
       lede: "With your PIN and the twelve words you made your keys from.",
       caution: "", back: "Back to sign in", done_heading: "", done_lede: "", done_note: "",
       password_heading: "A new password",
       password_lede: "You'll be signed in with it, and signed out everywhere else.",
       password_label: "New password", submit: "Reset and sign in" };
   }

   if( !fresh )
   {
      return Object.assign( { heading: "Recover this node",
       lede: "With the twelve words written down when it was set up. The node checks them and takes a new master password, then"
        + " shows admin's PIN.",
       caution: "", back: "Back to sign in", done_heading: "Recovered", done_lede: "The node is unlocked, with its new master password.",
       done_note: "Write it down - it may be a new one, and only this one works now. Then make a few unlock keys, in Home, so a"
        + " restart can be undone without the words." }, node_password );
   }

   return Object.assign( { heading: "Recover a node from its twelve words",
    lede: "This machine takes the place of one that was lost, failed or moved. With the words written down when that node was"
     + " set up, it becomes that node again - and the nodes holding its backups know it.",
    caution: "Check them against your paper. This machine has nothing to compare them with - twelve words that fit together"
     + " but aren't your node's would make a different node, one your backups don't know.",
    back: "Back", done_heading: "Recovered - it's your node again",
    done_lede: "Its identity is back from its words, with a new master password - so the nodes holding its backups know it.",
    done_note: "Write admin's PIN down - only this one works now. The node starts without its people, rooms and messages: they"
     + " come back when its data is restored from its backups, which isn't offered here yet." }, node_password );
}

// NOTE: The start point only moves on (2026-10-14) - a room's pinned messages come with every read, however old, and a
// read of nothing new but them would otherwise take it back to the oldest. "" is no start point yet.
function later_start_point( current, next )
{
   if( ( next === "" ) || ( ( current !== "" ) && ( current >= next ) ) )
      return current;

   return next;
}

// NOTE: Where the page goes while a phone's keyboard is over it (2026-12-31) - { top, height } in what is left to see, or null with no keyboard.
// Less hidden than "c_keyboard_least" is the browser's own bars, and a page zoomed into is the person's to move about.
const c_keyboard_least = 120;

function keyboard_fit( page_height, seen )
{
   var hidden = page_height - seen.height;

   if( ( hidden < c_keyboard_least ) || ( Math.abs( seen.scale - 1 ) > 0.02 ) )
      return null;

   return { top: Math.max( 0, Math.round( seen.top ) ), height: Math.round( seen.height ) };
}

// NOTE: Where to look again from without taking anything as read - the last message itself, seen already, and not the one after it
// (2026-12-24): asked from there twice, the node answers with only what has come since any other read of the room, so a message the
// call's own look had been given was never given here.
function peek_start_point( start_point )
{
   var at = parseInt( start_point, 10 );

   return ( at > 1 ) ? String( at - 1 ).padStart( c_unique_length, "0" ) : start_point;
}

// NOTE: Messages in the order they were said - by unique, those sharing one (a private copy and its receipt) as they came.
function in_time_order( messages )
{
   return ( messages || [ ] ).map( function( entry, i ) { return { entry: entry, i: i }; } ).sort( function( a, b )
   {
      var x = String( a.entry.unique || "" );
      var y = String( b.entry.unique || "" );

      return ( x === y ) ? ( a.i - b.i ) : ( ( x < y ) ? -1 : 1 );
   } ).map( function( item ) { return item.entry; } );
}

// NOTE: Pinning is an edit to nothing but the prefix, which pins or unpins (2026-10-14 - to a single space until the
// three-character prefixes, 2026-11-05). Only ordinary messages - not private
// ones, nor system events - and only by the room's owner, of anyone's message (2026-10-30: anyone could pin
// their own, in any room) - "can_pin( )". In a direct message the node named ("/a/b") either of its people pins or unpins
// their own messages, and only those - its owner too (2026-12-16).
function pin_options( unique )
{
   return "for=" + unique + ";text=";
}

function can_pin( entry, me, owner, room_name )
{
   if( !entry || ( entry.kind !== c_kind_chat ) || ( me === "" ) || entry.private || entry.deleted )
      return false;

   var dm = parse_dm_name( room_name );

   if( ( dm !== null ) && dm.server )
      return ( dm.people.indexOf( me ) >= 0 ) && ( entry.sender === me );

   return owner === me;
}

// NOTE: Deleting one's own message - an edit to two spaces, public or private ("edit_for_value( )"); a single space would
// pin it instead (2026-10-15).
function delete_options( unique, is_private )
{
   return "for=" + edit_for_value( unique, is_private ) + ";text=  ";
}

// NOTE: The node's refusals of a pin, said plainly - anything else as it came.
function pin_error_text( error )
{
   var text = String( error || "" ).replace( /^Error:\s*/, "" ).trim( );

   if( /Maximum pinned messages/i.test( text ) )
      return "This room already has " + c_most_pinned + " pinned messages, the most it can hold - unpin one first.";

   if( /modified to or from private|Pinning of private messages/i.test( text ) )
      return "A private message can't be pinned.";

   if( /Pinning messages for this room is owner only/i.test( text ) )
      return "Only the room's owner can pin or unpin its messages.";

   if( /only pin\/unpin your own direct messages/i.test( text ) )
      return "In a direct message you can pin or unpin only your own messages.";

   return text;
}

// NOTE: What the pinned strip shows, to redraw it only when that changes.
function pinned_signature( list )
{
   // NOTE: Its reactions too - shown in the strip (2026-10-29).
   return ( list || [ ] ).map( function( m )
   {
      return m.unique + ( m.edited ? "*" : "" ) + m.sender + " " + m.text + "\t" + JSON.stringify( m.reactions || [ ] );
   } ).join( "\n" );
}

// NOTE: The node's refusals, said plainly - anything else as it came. Words that are not the node's are answered
// "locked for administration" today - the mismatch is set, then a later check for an administration lock replaces it
// (seen 2026-10-09). It is also the answer while someone else is signing in as admin, which is rare.
// "fresh" - recovering onto a node not set up: no words can be wrong there, and it is not locked, so a refusal means
// someone else is setting it up just now (found by review, 2026-10-13).
function recovery_error_text( error, fresh )
{
   var text = String( error || "" ).replace( /^Error:\s*/, "" ).trim( );

   if( fresh && /locked for administration|not valid|has expired/i.test( text ) )
      return "Someone else is setting this node up just now - if it isn't you, disconnect it from the network. Otherwise try"
       + " again in a few minutes.";

   if( /identity mismatch/i.test( text ) )
      return "Those aren't this node's twelve words.";

   if( /not currently locked/i.test( text ) )
      return "This node isn't locked, so there is nothing to recover - sign in as usual.";

   if( /locked for administration/i.test( text ) )
      return "The node did not accept those words - check each one, and that they are in order.";

   return text;
}

// NOTE: Which step a refusal belongs on, the recovery being two (2026-10-13): "words" for words the node would not
// take, to be put right there - not its words, or the "locked for administration" it answered for them before; "password"
// for anything else. Onto a node not set up no words can be wrong, so never "words" ("recovery_error_text( )").
function recovery_error_step( error, fresh )
{
   if( fresh )
      return "password";

   return /identity mismatch|locked for administration/i.test( String( error || "" ) ) ? "words" : "password";
}

// NOTE: A person's own password reset with their words (2026-11-22) - the credentials sent to "/devices" as a claim's are, the name
// (or "" when this browser doesn't know it - the PIN says whose), the new password's hash, then the rounds and check of a guard line
// ("UK#:<rounds>:<check>", from "guard( )" in "ciyam_user_keys.js") a round under the one on their keys, which only the words make.
// "" for a guard line that isn't one.
function own_reset_credentials( name, hash, guard )
{
   var parts = /^UK#:([1-9][0-9]{0,6}):([0-9a-f]{64})$/.exec( String( guard || "" ) );

   if( !parts || ( String( name || "" ).indexOf( ":" ) >= 0 ) || !/^[0-9a-f]+$/.test( String( hash || "" ) ) )
      return "";

   return String( name || "" ) + ":" + hash + ":" + parts[ 1 ] + ":" + parts[ 2 ];
}

// NOTE: The rounds the node said the guard on the keys has, when the check sent was not under them - 0 for any other answer. The
// page then makes the check a round under those and sends it again.
function own_reset_rounds_asked( error )
{
   var found = /Keys guard has ([1-9][0-9]{0,6}) rounds/.exec( String( error || "" ) );

   return found ? Number( found[ 1 ] ) : 0;
}

// NOTE: A refusal of a reset with words, in plain words - and the step it belongs on: "words" for words (or a PIN) to put right,
// "password" for anything else.
function own_reset_error( error )
{
   var text = String( error || "" ).replace( /^Error:\s*/, "" ).trim( );

   var refusals = [
    [ /Incorrect words/i, "words", "Those aren't the words for your keys." ],
    [ /No keys guard|does not permit|cannot be reset with words/i, "words", "Ask your administrator to reset your password." ],
    [ /disabled/i, "words", "This account is disabled." ],
    [ /credentials are either invalid or incorrect/i, "words", "No account has that PIN." ],
    [ /no password to reset/i, "words", "Set this account up again, from New here?" ],
    [ /locked for administration/i, "password", "The node is locked." ],
    [ /Keys guard has/i, "password", "The node didn't take the words - try again." ] ];

   for( var i = 0; i < refusals.length; i++ )
   {
      if( refusals[ i ][ 0 ].test( text ) )
         return { step: refusals[ i ][ 1 ], text: refusals[ i ][ 2 ] };
   }

   return { step: "password", text: ( text !== "" ) ? text : "The password could not be reset." };
}

// NOTE: A session the node could not start - "Was unable to start a web session".
function is_no_session_error( error )
{
   return /unable to start a web session/i.test( String( error || "" ) );
}

const c_sign_in_no_session = "The node couldn't start a session just now - wait a moment, then try again.";

// NOTE: The node's refusal of a blocked device (commit "d370affc", ISS-053) - its own error since, where it had "Invalid device
// identity", which a sign in with a typed password takes as a node set up again and tries once more as a new device.
const c_sign_in_blocked = "This device has been blocked from signing in as this account, from My account on one of its devices.";

function is_blocked_device_error( error )
{
   return /This device is no longer available/.test( String( error || "" ) );
}

// NOTE: The node's chat (IRC) not turned on - every room and message request answered "IRC usage is not currently
// available." (2026-10-13: the default on a development node). The session itself is good; the chat says why.
function irc_unavailable( response )
{
   return /IRC usage is not currently available/i.test( String( response || "" ) );
}

function encode_channel_field( value )
{
   return encodeURIComponent( String( value || "" ) ).replace( /-/g, "%2D" );
}

function decode_channel_field( value )
{
   try
   {
      return decodeURIComponent( String( value || "" ) );
   }
   catch( e )
   {
      return "";
   }
}

// NOTE: The saved account list is a comma separated string in localStorage, shared with
// "test_web_session.html" - both read the same "cws.access" key. Parsing and formatting
// live here, as one pair, because doing it inline in three places is what allowed a blank
// entry to get in: "".split( "," ) is [ "" ], not [ ], so an emptied list came back as a
// single nameless account and the next PIN appended to it, giving ",11111". That then
// broke the harness PIN list as well as ours.
function parse_access_list( stored )
{
   if( ( stored === null ) || ( stored === undefined ) )
      return [ ];

   var entries = String( stored ).split( "," );

   var valid = [ ];

   for( var i = 0; i < entries.length; i++ )
   {
      var entry = entries[ i ].trim( );

      if( ( entry !== "" ) && ( valid.indexOf( entry ) < 0 ) )
         valid.push( entry );
   }

   return valid;
}

// NOTE: Returns null when nothing is left, so the caller removes the key rather than
// storing an empty string - "if intending to wipe the access it should be deleted
// (rather than set to an empty string)".
function format_access_list( entries )
{
   var valid = parse_access_list( ( entries || [ ] ).join( "," ) );

   return ( valid.length === 0 ) ? null : valid.sort( ).join( "," );
}

// NOTE: Each page of the node keeps to one browser tab, named for it, so moving between them
// reuses a tab rather than opening another (2026-10-02). Lower case and hyphens - names
// starting "_" are reserved by browsers.
const c_tab_call = "ciyam-call";
const c_tab_chat = "ciyam-chat";
const c_tab_accounts = "ciyam-accounts";
const c_tab_console = "ciyam-console";

// NOTE: The files a page runs, by name as the node's "/file-times" takes them - its own page and what that loaded, from "addresses"
// (2026-12-31, for telling an open page that the node has newer ones). Only what makes the page work, not its pictures or fonts.
function page_files( addresses, origin )
{
   var names = [ ];

   addresses.forEach( function( address )
   {
      if( String( address ).indexOf( origin + "/" ) !== 0 )
         return;

      var name = address.substring( origin.length + 1 ).split( "#" )[ 0 ];

      if( /^[A-Za-z0-9_\/-]+(\.[A-Za-z0-9_-]+)*\.(html|form|js|css)$/.test( name ) && ( names.indexOf( name ) < 0 ) )
         names.push( name );
   } );

   return names.sort( );
}

// NOTE: What "/file-times" answers - "<unix time> <name>" a line, for the files it has - as { name: time }.
function parse_file_times( text )
{
   var times = { };

   String( text || "" ).split( "\n" ).forEach( function( line )
   {
      var parts = line.trim( ).match( /^([0-9]+) (.+)$/ );

      if( parts !== null )
         times[ parts[ 2 ] ] = parts[ 1 ];
   } );

   return times;
}

// NOTE: Which of the files have changed between two answers, each with its new time - "" for none. One missing from either is left
// out, as the node may just not have answered for it.
function file_times_changed( before, after )
{
   return Object.keys( before ).filter( function( name )
   {
      return Object.prototype.hasOwnProperty.call( after, name ) && ( after[ name ] !== before[ name ] );
   } ).sort( ).map( function( name ) { return name + " " + after[ name ]; } ).join( "," );
}

// NOTE: The app switcher - the same in every app (2026-10-08: no "Back to", one switcher, its button the
// CIYAM mark and the app's name). Every app, this one marked: Home, Chat, the accounts page - "My account" for
// everyone since People moved into Home (2026-10-11), "Accounts" for admin before - and the console, admin's and never
// on a phone. Each with its page and its tab; Home's tab is "c_tab_home" in "home_parse.js", named here as it is,
// since the Home page loads both.
function switcher_apps( is_admin, is_phone, current )
{
   var apps = [
      { key: "home", title: "Home", note: "The node, and what needs you", page: "home.html", tab: "ciyam-home" },
      { key: "chat", title: "Chat", note: "Rooms and messages", page: "chat.html", tab: c_tab_chat },
      { key: "account", title: switcher_title( "account", is_admin ), note: "Your password and devices",
       page: "account.html", tab: c_tab_accounts }
   ];

   if( is_admin && !is_phone )
      apps.push( { key: "console", title: "Console", note: "Admin · developer tools", page: "console.html", tab: c_tab_console } );

   return apps.map( function( app )
   {
      app.current = ( app.key === current );

      return app;
   } );
}

// NOTE: The node's version for the apps' About (2026-12-04) - the node's "version" answer, as numbers and dots, else "" (an error, an
// older node without it, or anything else).
function node_version_text( answer )
{
   var text = String( answer || "" ).trim( );

   return /^[0-9]{1,6}(\.[0-9]{1,6}){0,3}$/.test( text ) ? text : "";
}

// NOTE: "Sign out" from any of them - the session is shared, not owned, so whichever app signs out
// tells every tab on the same session, on a channel of its own ("ciyam_session"), whoever opened whom. Any
// other message, or one for another session, is not for this tab.
const c_session_channel_name = "ciyam_session";

function signed_out_message( session )
{
   return { kind: "signed_out", sessid: String( session.sessid || "" ), access: String( session.access || "" ),
    device: String( session.device || "" ) };
}

// NOTE: Or of the same account on this device (2026-12-25), where the node keeps one session for it - this tab may have a newer one already,
// or be "signing_in" for one.
function is_signed_out_here( data, session, signing_in )
{
   if( !data || ( typeof data !== "object" ) || ( data.kind !== "signed_out" ) || ( ( session.sessid === "" ) && !signing_in ) )
      return false;

   return ( ( session.sessid !== "" ) && ( data.sessid === session.sessid ) )
    || ( !!data.access && !!data.device && ( data.access === session.access ) && ( data.device === session.device ) );
}

// NOTE: The app's name beside the CIYAM mark on the switcher's button.
function switcher_title( key, is_admin )
{
   var titles = { home: "Home", chat: "Chat", account: "My account", console: "Console" };

   return titles[ key ] || "";
}

// NOTE: The session this tab is on, kept for the tab, so an app switched to in it - or a reload - carries on without a
// second sign in (2026-10-09: the switcher opens apps in this tab). In "sessionStorage" - one for each tab,
// gone when it closes, and shared by every app the tab shows. Only what requests need once signed in: never the
// hashed password, which is used only to work out the session at the sign in. Read back, anything not of that shape
// is nothing. Home kept its own from 2026-10-08.
const c_tab_session_key = "ciyam.session";

function format_tab_session( ciyam_like )
{
   return JSON.stringify( { access: ciyam_like.access, device: ciyam_like.device, sessid: ciyam_like.sessid,
    unique: ciyam_like.unique, username: ciyam_like.username, is_admin: !!ciyam_like.is_admin } );
}

function parse_tab_session( stored )
{
   try
   {
      var value = JSON.parse( stored );

      if( !value || ( typeof value !== "object" ) )
         return null;

      var text = function( name ) { return ( typeof value[ name ] === "string" ) ? value[ name ] : ""; };

      if( !/^[0-9]{5}$/.test( text( "access" ) ) || !/^[0-9a-f]+$/i.test( text( "sessid" ) ) || ( text( "device" ) === "" ) )
         return null;

      return { access: text( "access" ), device: text( "device" ), sessid: text( "sessid" ), unique: text( "unique" ),
       username: text( "username" ), is_admin: ( value.is_admin === true ) };
   }
   catch( e )
   {
      return null;
   }
}

// NOTE: Choosing an app opens it in this tab, unless a new one is asked for - by the button at the row's right, or
// the browser's own ways of asking: ctrl or cmd and click, shift and click, the middle button.
function switch_wants_new_tab( event_like )
{
   var event = event_like || { };

   return !!( event.ctrlKey || event.metaKey || event.shiftKey || ( event.button === 1 ) );
}

// NOTE: One row of the switcher - what choosing it does ("current", "here", or "go" to the tab it is open in), the
// line under its name, and the button at its right ("new" for a new tab, "go", or none). An app open in another tab
// on this session is gone to rather than opened again, so there are never two of one.
function switcher_row( app, open_elsewhere )
{
   if( app.current )
      return { action: "current", note: "You are here", button: "", label: "" };

   if( open_elsewhere )
      return { action: "go", note: "Open in another tab", button: "go", label: "Go to the tab " + app.title + " is open in" };

   return { action: "here", note: app.note, button: "new", label: "Open " + app.title + " in a new tab" };
}

// NOTE: Which apps are open in other tabs on this session - asked on the session's channel when an app signs in and
// each time the switcher opens; every app on the same session answers with its own key and its page's id ("g_self"),
// and says so unasked when it signs in. A page leaving - another app in its tab, or the tab closed - says that too, so
// its app is no longer counted, and a console linked to it carries on by itself (found by review, 2026-10-09).
// Anything else is not an answer.
function which_apps_message( sessid )
{
   return { kind: "which_apps", sessid: String( sessid || "" ) };
}

function app_open_message( sessid, app, page )
{
   return { kind: "app_open", sessid: String( sessid || "" ), app: String( app || "" ), page: String( page || "" ) };
}

function page_left_message( sessid, page )
{
   return { kind: "page_left", sessid: String( sessid || "" ), page: String( page || "" ) };
}

function is_which_apps_here( data, sessid )
{
   return !!data && ( typeof data === "object" ) && ( data.kind === "which_apps" )
    && ( typeof data.sessid === "string" ) && ( data.sessid !== "" ) && ( data.sessid === sessid );
}

// NOTE: { app, page } for an app open on this session, or null.
function app_open_here( data, sessid )
{
   if( !data || ( typeof data !== "object" ) || ( data.kind !== "app_open" ) || ( typeof data.app !== "string" ) )
      return null;

   if( ( typeof data.sessid !== "string" ) || ( data.sessid === "" ) || ( data.sessid !== sessid ) )
      return null;

   if( !/^[a-z]+$/.test( data.app ) || ( typeof data.page !== "string" ) || !/^\d+$/.test( data.page ) )
      return null;

   return { app: data.app, page: data.page };
}

// NOTE: The id of a page on this session that has left, or "".
function page_left_here( data, sessid )
{
   if( !data || ( typeof data !== "object" ) || ( data.kind !== "page_left" ) || ( typeof data.page !== "string" ) )
      return "";

   if( ( typeof data.sessid !== "string" ) || ( data.sessid === "" ) || ( data.sessid !== sessid ) )
      return "";

   return /^\d+$/.test( data.page ) ? data.page : "";
}

// NOTE: What to do with the tab found by a name: "load" an empty one (there was none - the
// browser has just made it), "focus" one already on this session (no reload - it keeps its
// place), or open a "new" one when the tab found is signed in some other way or not at all,
// rather than reload over someone's session.
function choose_tab_action( is_blank, their_sessid, our_sessid )
{
   if( is_blank )
      return "load";

   if( ( ( their_sessid || "" ) !== "" ) && ( their_sessid === our_sessid ) )
      return "focus";

   return "new";
}

// NOTE: The one function here that touches the browser: opens "url" in the tab named "name", as
// "choose_tab_action( )" decides. The pages share an origin, so the tab found can be looked into
// without reloading it. A browser finds a named tab only among tabs related to this one - opened
// from it or from each other - so one opened by typing its address may still get a second tab.
// "on_focus" runs in a tab that is reused, to take it to the right place.
function open_app_tab( name, url, our_sessid, on_focus )
{
   var found = null;

   try
   {
      found = window.open( "", name );
   }
   catch( e )
   {
   }

   if( !found )
   {
      window.open( url, "_blank" );

      return;
   }

   var blank = false;
   var theirs = "";

   try
   {
      blank = ( found.location.href === "about:blank" );
      theirs = ( found.ciyam && found.ciyam.sessid ) ? found.ciyam.sessid : "";
   }
   catch( e )
   {
   }

   var action = choose_tab_action( blank, theirs, our_sessid );

   if( action === "load" )
      found.location.href = url;
   else if( action === "focus" )
   {
      if( on_focus )
         on_focus( found );

      found.focus( );
   }
   else
      window.open( url, "_blank" );
}

// NOTE: A page's address without "source=" - the page it was linked to - keeping everything else
// and the "#...". While linked it stays, so a reload links straight back; once the link has ended
// it goes, so a reload does not try to link again (2026-10-02).
function address_without_source( href )
{
   var url = new URL( href );

   url.searchParams.delete( "source" );

   return url.pathname + url.search + url.hash;
}

// NOTE: "Open a linked tab" opens on the room the user is in - "#room=<number>" in its address
// (2026-10-02: in a linked tab opened on another room, a message typed in the first did not appear).
const c_room_hash_prefix = "#room=";

function linked_tab_address( href, source, room )
{
   var url = new URL( href );

   url.searchParams.set( "source", source );

   url.hash = /^\d{7}$/.test( String( room || "" ) ) ? c_room_hash_prefix + room : "";

   return url.toString( );
}

// NOTE: A call answered from another app's page (2026-12-21) - the chat opened on its direct message, the call answered as it rings
// there. Said in the browser's storage, taken once and soon, and never by the address (found by review, 2026-12-22: a link to the
// chat with the room in its address, posted by the other person, would have answered their next call unasked).
const c_answer_key = "cws.answer";
const c_answer_taken_ms = 30000;

// NOTE: "in_own_tab" - for the call's own tab alone (2026-12-24, "call_tab.js"), not a chat open in another.
function answer_note( room, username, now, in_own_tab )
{
   var note = { room: String( room || "" ), username: String( username || "" ), until: now + c_answer_taken_ms };

   if( in_own_tab )
      note.own_tab = true;

   return JSON.stringify( note );
}

// NOTE: The answer noted, as { room, username } - with "own_tab" if for the call's own tab - or null if none, not soon enough or not one.
function answer_take( text, now )
{
   var note = null;

   try
   {
      note = JSON.parse( String( text || "" ) );
   }
   catch( e )
   {
      return null;
   }

   if( !note || ( typeof note.room !== "string" ) || !/^\d{7}$/.test( note.room ) || ( typeof note.username !== "string" )
    || ( note.username === "" ) || ( typeof note.until !== "number" ) || ( now > note.until ) )
      return null;

   var answer = { room: note.room, username: note.username };

   if( note.own_tab === true )
      answer.own_tab = true;

   return answer;
}

// NOTE: Where a call opens, kept for the device (2026-12-24) - in the page where none is chosen, a box over it elsewhere
// ("chat_call_over.js"), or its own tab ("call_tab.js").
const c_call_in_key = "cws.call_in";
const c_call_in_tab = "tab";
const c_call_in_here = "here";

const c_call_in_choices = [ c_call_in_tab, c_call_in_here ];

function call_in_choice( kept )
{
   return ( c_call_in_choices.indexOf( kept ) >= 0 ) ? kept : c_call_in_here;
}

// NOTE: The call's own tab's title (2026-12-24) - "who" a person, or a room for a group call; "" with no call.
function call_page_title( who, group )
{
   return ( who === "" ) ? "CIYAM Call" : ( ( group ? "Call in " : "Call with " ) + who );
}

// NOTE: A read of a whole room ("from=0") as one that leaves it unread ("from=1", the node's peek) - any other as it is.
function unread_options( options )
{
   return ( options === "from=0" ) ? "from=1" : ( ( options === "from=@0" ) ? "from=@1" : options );
}

// NOTE: How many of "rows" - { unique, own, shown }, in their order - are others' messages after "unique", and after this person's own last
// one: having said something since, they have seen what was before it.
function messages_since( rows, unique )
{
   var count = 0;

   rows.forEach( function( row )
   {
      if( !row.shown || ( row.unique <= unique ) )
         return;

      count = row.own ? 0 : ( count + 1 );
   } );

   return count;
}

// NOTE: What has been seen in the open room, for "messages_since( )" - { room, unique, read }: its newest message when last in front, once it has
// been read ("whole", from its start) at all. Opened, all there is is seen; read afresh, as after a lost connection, only if in front. A room
// chosen again has its list emptied until it is read, which is not a room with nothing in it.
function tray_seen_next( seen, room, rows, in_front, whole )
{
   var next = ( seen.room === room ) ? { room: room, unique: seen.unique, read: seen.read } : { room: room, unique: "", read: false };

   if( ( in_front && ( rows.length > 0 ) ) || ( whole && !next.read ) )
      next.unique = ( rows.length > 0 ) ? rows[ rows.length - 1 ].unique : "";

   if( whole )
      next.read = true;

   return next;
}

// NOTE: A call to be made in its own tab, noted as an answer is and for as long - { room, group, video, p2p, join }: a room's call rather
// than a direct one, with the camera, peer to peer, and one going to be joined rather than one begun.
const c_call_start_key = "cws.call_start";

function call_start_note( start, username, now )
{
   return JSON.stringify( { room: String( start.room || "" ), group: !!start.group, video: !!start.video, p2p: !!start.p2p, join: !!start.join,
    username: String( username || "" ), until: now + c_answer_taken_ms } );
}

function call_start_take( text, now )
{
   var known = answer_take( text, now );

   if( known === null )
      return null;

   var note = JSON.parse( text );

   return { room: known.room, username: known.username, group: note.group === true, video: note.video === true, p2p: note.p2p === true,
    join: note.join === true };
}

// NOTE: The call going on in its own tab, as that tab marks it for the others - "who" it is with, or the room's name. Every 2 seconds, so
// one not marked for 10 has gone.
const c_call_mark_key = "cws.call_going";
const c_call_mark_ms = 10000;

function call_mark_note( room, who, username, now )
{
   return JSON.stringify( { room: String( room || "" ), who: String( who || "" ), username: String( username || "" ), until: now + c_call_mark_ms } );
}

// NOTE: As { room, who } if it is this person's and still going - one further ahead than a mark ever is comes from a clock since put back.
function call_mark_read( text, username, now )
{
   var known = answer_take( text, now );

   if( ( known === null ) || ( known.username !== username ) )
      return null;

   var note = JSON.parse( text );

   if( note.until > now + c_call_mark_ms )
      return null;

   return { room: known.room, who: ( typeof note.who === "string" ) ? note.who : "" };
}

// NOTE: The node's answer to which call is ringing for this person (its "ring", 2026-12-21) - "<room> <caller> <seconds left>" - as
// { room, caller, left }, or null for none ("[none]"), an error or anything else.
function parse_ring_reply( text )
{
   var match = /^(\d{7}) ([a-z][a-z0-9-]{0,31}) (\d{1,4})$/.exec( String( text || "" ).trim( ) );

   return ( match === null ) ? null : { room: match[ 1 ], caller: match[ 2 ], left: parseInt( match[ 3 ], 10 ) };
}

// NOTE: The sounds a call can ring with, kept for the device (2026-12-22, "ring_get( )" in "ring.js") - the first where none is chosen.
// Another needs a line here and its notes in "c_ring_sounds" ("ring.js").
const c_ring_key = "cws.ring";

const c_ring_choices =
[
   { key: "marimba", label: "Marimba" },
   { key: "telephone", label: "Telephone" }
];

function ring_choice( kept )
{
   var found = c_ring_choices.filter( function( entry ) { return entry.key === kept; } );

   return ( found.length > 0 ) ? found[ 0 ].key : c_ring_choices[ 0 ].key;
}

// NOTE: The sounds a new message's notification can come with, kept for the device (2026-12-22, "chime_get( )" in "ring.js") - the first
// where none is chosen. Another needs a line here and its notes in "c_chime_sounds" ("ring.js").
const c_chime_key = "cws.chime";
const c_chime_none = "none";

const c_chime_choices =
[
   { key: "chime", label: "Chime" },
   { key: "pop", label: "Pop" },
   { key: c_chime_none, label: "None" }
];

function chime_choice( kept )
{
   var found = c_chime_choices.filter( function( entry ) { return entry.key === kept; } );

   return ( found.length > 0 ) ? found[ 0 ].key : c_chime_choices[ 0 ].key;
}

// NOTE: When one last sounded, in any of the browser's tabs - several messages together, or the chat open twice, sound once.
const c_chime_at_key = "cws.chime_at";
const c_chime_gap_ms = 4000;

// NOTE: "last" as kept, or null. One later than now is a clock since put back, not a reason to be silent until then.
function chime_due( last, now )
{
   var at = parseInt( last, 10 );

   return !( at <= now ) || ( now - at >= c_chime_gap_ms );
}

// NOTE: The room an address asks for, or "" - only a seven digit room number.
function room_from_hash( hash )
{
   var text = String( hash || "" );

   if( text.indexOf( c_room_hash_prefix ) !== 0 )
      return "";

   var room = text.substring( c_room_hash_prefix.length );

   return /^\d{7}$/.test( room ) ? room : "";
}

// NOTE: In the browser - drops "source=" from the address bar without loading the page again or
// adding to its history.
function forget_source( )
{
   try
   {
      history.replaceState( null, "", address_without_source( window.location.href ) );
   }
   catch( e )
   {
   }
}

// NOTE: "Remember on this device" - the chat's and the accounts page's sign in. "none" forgets
// the account, "access" keeps its PIN, "full" its PIN and password hash. Three outcomes, not two:
// the harness has had "creds retain partial" all along - keep the PIN, drop the password - which a
// single checkbox could not express.
// NOTE: A PIN is not shown once its account is made - it is meant to be known only by its user and the administrator, and
// on screen anyone looking over a shoulder could read it (2026-10-10). Each PIN saved on this device keeps its
// account's name beside it ("cws.name_<pin>"), and the sign in's list shows that in place of the PIN.
const c_saved_name_prefix = "cws.name_";

// NOTE: The name an account goes by on screen - never its PIN. Admin has no username of its own.
function account_display_name( username, is_admin )
{
   var name = String( username || "" ).trim( );

   if( name !== "" )
      return name;

   return is_admin ? "admin" : "Your account";
}

// NOTE: Display names (2026-12-21) - a name of a person's own for others to see in place of their username, kept by the node as its
// UTF-8 in hex (so any characters can be used), unique there, at most 50 bytes, and never another's username.
const c_display_most_bytes = 50;

// NOTE: What a display name can't hold - control characters, and those unseen or turning text around (zero width but the joiner emoji
// need, direction marks and overrides, the byte order mark, blank fillers) - so a name can't hide what it is.
const c_display_hidden = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/;

function display_bytes( text )
{
   return new TextEncoder( ).encode( String( text || "" ) );
}

// NOTE: As the node keeps it - lower case hex.
function display_to_hex( text )
{
   return Array.from( display_bytes( text ) ).map( function( byte ) { return ( byte < 16 ? "0" : "" ) + byte.toString( 16 ); } ).join( "" );
}

// NOTE: The display name the node's hex is, or "" - for one that isn't UTF-8, is too long, or holds what one can't (set before the
// rules were, or by another client), so the username is shown instead.
function display_from_hex( hex )
{
   var text = String( hex || "" );

   if( !/^([0-9a-fA-F]{2})+$/.test( text ) || ( text.length > c_display_most_bytes * 2 ) )
      return "";

   var bytes = new Uint8Array( text.length / 2 );

   for( var i = 0; i < bytes.length; i++ )
      bytes[ i ] = parseInt( text.substr( i * 2, 2 ), 16 );

   try
   {
      var name = new TextDecoder( "utf-8", { fatal: true } ).decode( bytes );

      return ( ( name.trim( ) === name ) && ( name !== "" ) && !c_display_hidden.test( name ) ) ? name : "";
   }
   catch( e )
   {
      return "";
   }
}

// NOTE: What is wrong with "text" as a display name, or "" - empty is none.
function display_problem( text )
{
   var name = String( text || "" ).trim( );

   if( name === "" )
      return "";

   if( c_display_hidden.test( name ) )
      return "It can't hold invisible or control characters.";

   if( display_bytes( name ).length > c_display_most_bytes )
      return "Too long - at most 50 letters, fewer with accents or emoji.";

   if( name.toLowerCase( ) === "admin" )
      return "That's a username - choose another.";

   return "";
}

// NOTE: The node's "displays" answer ("<name> <hex>" a line, or "[none]") as { <name>: <display name> } - a line that isn't one left out.
function displays_parse( text )
{
   var found = { };

   String( text || "" ).split( "\n" ).forEach( function( line )
   {
      var match = /^([a-z][-a-z0-9]{1,10}[a-z0-9]) ([0-9a-f]+)$/.exec( line.trim( ) );
      var name = ( match === null ) ? "" : display_from_hex( match[ 2 ] );

      if( name !== "" )
         found[ match[ 1 ] ] = name;
   } );

   return found;
}

// NOTE: Your own display name from your row of the node's users, asked with "extra=DISPLAY" - "<pin> <name>[<mark>] <hex>", the hex
// left off for none - as "" for none, or null for an answer that isn't a row.
function own_display_parse( text )
{
   var parts = String( text || "" ).trim( ).split( " " );

   if( ( parts.length < 2 ) || ( parts.length > 3 ) || !/^[0-9]+$/.test( parts[ 0 ] ) )
      return null;

   return ( parts.length === 3 ) ? display_from_hex( parts[ 2 ] ) : "";
}

// NOTE: How a person is shown - their display name if they have one ("displays", { <name>: <display name> }), else their username.
function person_name( name, displays )
{
   var username = String( name || "" );

   return ( displays && Object.prototype.hasOwnProperty.call( displays, username ) && displays[ username ] ) ? displays[ username ] : username;
}

// NOTE: A saved account in the sign in's list - its name, or for one saved before names were kept, its place in the list
// ("Saved account 2") until it next signs in.
function saved_account_label( name, n )
{
   var text = String( name || "" ).trim( );

   return ( text !== "" ) ? text : "Saved account " + ( n + 1 );
}

// NOTE: The saved accounts as the sign in lists them - by name, A to Z whatever the case, then any saved before names were
// kept, in the order saved (2026-10-11: "the ordering should probably be alphabetic"). Takes { pin, name } and gives
// each its "label" too.
function order_saved_accounts( accounts )
{
   var named = ( accounts || [ ] ).filter( function( account ) { return String( account.name || "" ).trim( ) !== ""; } );
   var unnamed = ( accounts || [ ] ).filter( function( account ) { return String( account.name || "" ).trim( ) === ""; } );

   named.sort( function( a, b )
   {
      var x = a.name.trim( ).toLowerCase( );
      var y = b.name.trim( ).toLowerCase( );

      if( x !== y )
         return ( x < y ) ? -1 : 1;

      return ( a.pin < b.pin ) ? -1 : ( ( a.pin > b.pin ) ? 1 : 0 );
   } );

   return named.map( function( account ) { return { pin: account.pin, label: account.name.trim( ) }; } )
    .concat( unnamed.map( function( account, n ) { return { pin: account.pin, label: saved_account_label( "", n ) }; } ) );
}

// NOTE: Which saved account the sign in starts on - the one this tab was last signed in as, when it is saved, so signing
// out and back in needs no choosing (2026-10-11); otherwise the first.
function chosen_saved_index( ordered, last_pin )
{
   for( var i = 0; i < ( ordered || [ ] ).length; i++ )
   {
      if( ordered[ i ].pin === last_pin )
         return i;
   }

   return 0;
}

// NOTE: The stored keys of names whose PIN is no longer saved - left when a PIN is forgotten elsewhere (the console's
// "creds", a recovery), so the sign in lets them go as it lists the rest.
function stale_saved_names( keys, stored )
{
   var saved = parse_access_list( stored );

   return ( keys || [ ] ).filter( function( key )
   {
      return ( String( key ).indexOf( c_saved_name_prefix ) === 0 ) && ( saved.indexOf( key.substr( c_saved_name_prefix.length ) ) < 0 );
   } );
}

// NOTE: What is kept for one account on this device whether or not it is remembered - its recent emoji, the
// announcements it dismissed - is keyed by the account's name, not its PIN, so "Remember: Nothing" leaves no PIN behind
// (2026-10-11). The "@" sets these keys apart from the ones kept by PIN before.
const c_storage_dismissed_by_name = "cws.dismissed@";
const c_storage_emoji_recent_by_name = "cws.emoji_recent@";

// NOTE: The rooms whose pinned strip this account shut, on this device - open is the default (2026-10-14: they
// should stand out - a to-do list, room guidelines). A list of room numbers, read by "parse_dismissed( )".
const c_storage_pinned_shut_by_name = "cws.pinned_shut@";

function with_pinned_shut( rooms, room, shut )
{
   var others = ( rooms || [ ] ).filter( function( entry ) { return entry !== room; } );

   return shut ? others.concat( [ room ] ) : others;
}

function account_storage_key( prefix, username, is_admin )
{
   return prefix + account_display_name( username, is_admin );
}

// NOTE: Desktop notifications (2026-10-20) - from the chat only, while it is open but not in front; who and where,
// never what was said; switched in the chat's account menu and on My account ("notify.js"). Kept per account on this
// browser: "on", "off", or nothing - not asked yet.
const c_storage_notify_by_name = "cws.notify@";
const c_storage_chat_open_by_name = "cws.chat_open@";
const c_storage_notify_told_by_name = "cws.notify_told@";

// NOTE: A room as a notification names it - a conversation by its other people, any other room by its name.
function notify_room_title( name, me, displays )
{
   return is_dm_name( name ) ? dm_title( name, me, displays ) : String( name || "" );
}

// NOTE: What has come since the last look at the room list - "before" what was seen then (null on the first look, which
// notifies of nothing), the open room left out (its own messages say who - "messages_notification( )"). A room whose unread
// count went up, and an invitation not there before - a request for a conversation, or to a room. Returns the
// notifications and what is seen now, for next time. "invitations_known" - whether they have been read yet: they are read after
// the first room list, so until then an empty list is not news, and the first one read is what was waiting, not new (found
// testing - every invitation waiting notified on signing in).
// "open_hidden" - the tab is hidden, so the open room is not being read and is told of too: by how far its total has gone up,
// as its unread count need not move while it is the open room (found testing). People by their display names ("displays", 2026-12-21).
function notifications_due( before, rooms, invitations, open_room, me, invitations_known, open_hidden, displays )
{
   var seen = { unread: { }, total: { }, invited: { }, invites_known: !!invitations_known };
   var notes = [ ];

   ( rooms || [ ] ).forEach( function( entry )
   {
      seen.unread[ entry.room ] = entry.unread || 0;
      seen.total[ entry.room ] = entry.total || 0;
   } );

   ( invitations || [ ] ).forEach( function( invite ) { seen.invited[ invite.room ] = true; } );

   if( !before )
      return { notes: notes, seen: seen };

   ( rooms || [ ] ).forEach( function( entry )
   {
      var now = entry.unread || 0;

      if( entry.room === open_room )
      {
         var was = ( before.total && ( before.total[ entry.room ] !== undefined ) ) ? before.total[ entry.room ] : ( entry.total || 0 );
         var more = ( entry.total || 0 ) - was;

         if( open_hidden && ( more > 0 ) )
            notes.push( { room: entry.room, tag: "room-" + entry.room, title: notify_room_title( entry.name, me, displays ),
             body: ( more === 1 ) ? "New message" : more + " new messages" } );

         return;
      }

      if( now <= ( before.unread[ entry.room ] || 0 ) )
         return;

      notes.push( { room: entry.room, tag: "room-" + entry.room, title: notify_room_title( entry.name, me, displays ),
       body: ( now === 1 ) ? "New message" : now + " new messages" } );
   } );

   ( invitations || [ ] ).forEach( function( invite )
   {
      if( !before.invites_known || !invitations_known || before.invited[ invite.room ] )
         return;

      var conversation = is_dm_name( invite.name );

      notes.push( { room: invite.room, invite: true, tag: "invite-" + invite.room,
       title: conversation ? dm_title( invite.name, me, displays ) : String( invite.name || invite.room ),
       body: conversation ? "Wants to start a conversation" : "Invitation from " + person_name( invite.inviter, displays ) } );
   } );

   return { notes: notes, seen: seen };
}

// NOTE: Whether the chat is open in this browser for this person, by the mark it leaves with each read of the rooms (2026-12-23,
// "notify_chat_mark( )" in "notify.js") - every 3 seconds, or a minute in a tab long hidden, so one older than that is of a chat gone.
const c_chat_mark_ms = 90000;

function chat_mark_fresh( mark, now )
{
   var at = parseInt( mark, 10 );

   return ( at > 0 ) && ( at <= now ) && ( ( now - at ) < c_chat_mark_ms );
}

// NOTE: Those of "notes" that no other page of this browser has told of (2026-12-23) - Home and My account may both be open, each looking by
// itself, one maybe a minute behind in a tab long hidden. "told" is what has been, by tag - the room's total then, and when; "totals" the
// rooms' now. The same total is the same news, but only for a while, as a room's can go down and come back. Returns those to tell of, and
// what has been told with them.
const c_notify_told_ms = 120000;

function notes_untold( told, notes, totals, now )
{
   var kept = { };

   Object.keys( told || { } ).forEach( function( tag )
   {
      var age = now - told[ tag ].at;

      if( ( age >= 0 ) && ( age < c_notify_told_ms ) )
         kept[ tag ] = told[ tag ];
   } );

   var untold = notes.filter( function( note )
   {
      var total = note.invite ? 0 : ( ( totals || { } )[ note.room ] || 0 );

      if( kept[ note.tag ] && ( kept[ note.tag ].total === total ) )
         return false;

      kept[ note.tag ] = { total: total, at: now };

      return true;
   } );

   return { notes: untold, told: kept };
}

// NOTE: Whose display names those notifications could say - the others in each direct message, and whoever invites.
function notify_people( rooms, invitations, me )
{
   var names = [ ];

   ( rooms || [ ] ).concat( invitations || [ ] ).forEach( function( entry )
   {
      var dm = parse_dm_name( entry.name );

      ( ( dm !== null ) ? dm.people : [ ] ).concat( entry.inviter || [ ] ).forEach( function( name )
      {
         if( ( name !== me ) && ( names.indexOf( name ) < 0 ) )
            names.push( name );
      } );
   } );

   return names;
}

// NOTE: New messages in the open room, while the chat is not in front - from others, not system lines; who, never what. A
// read brings the room's pinned messages every time, so they are left out, as is anything not after "after", where the read
// began (found by review - a pinned message from someone else notified on every poll). People by their display names ("displays").
function messages_notification( messages, me, room, room_name, after, displays )
{
   var from_others = ( messages || [ ] ).filter( function( message )
   {
      return message && ( message.kind === c_kind_chat ) && ( message.sender !== me ) && !message.deleted && !message.pinned
       && ( !after || ( String( message.unique || "" ) > after ) );
   } );

   if( from_others.length === 0 )
      return null;

   var senders = [ ];

   from_others.forEach( function( message ) { if( senders.indexOf( message.sender ) < 0 ) senders.push( message.sender ); } );

   senders = senders.map( function( sender ) { return person_name( sender, displays ); } );

   return { room: room, tag: "room-" + room, title: notify_room_title( room_name, me, displays ),
    body: ( from_others.length === 1 ) ? "New message from " + senders[ 0 ] : from_others.length + " new messages from " + senders.join( ", " ) };
}

// NOTE: The switch's line - "setting" as kept, "state" what the browser allows ("notify_state( )" in "notify.js").
function notify_status_text( setting, state )
{
   if( state === "insecure" )
      return "Not available here - notifications need the node's https address.";

   if( state === "unsupported" )
      return "This browser does not offer notifications.";

   if( state === "blocked" )
      return "Blocked for this site - allow notifications in the browser's site settings, then turn them on here.";

   // NOTE: The browser's question closed without an answer - not refused, so asking again will work (found by review).
   if( state === "dismissed" )
      return "Not turned on - the browser's question was closed without an answer. Turn them on again to be asked.";

   return ( setting === "on" ) ? "On - who and where, never what was said." : "Off";
}

// NOTE: The switch's word in the chat's account menu.
function notify_menu_word( on, state )
{
   return ( state === "ok" ) ? ( on ? "On" : "Off" ) : "Unavailable";
}

// NOTE: Whether the chat offers them, once - not asked yet, and the browser can give them.
function notify_offer_bar( setting, state )
{
   return ( setting === "" ) && ( state === "ok" );
}

// NOTE: What the rooms' line offers (2026-12-06, the UI review: a banner over every screen until answered) - nothing until a message
// has come while the chat was in the background ("missed"), then once: "desktop" the browser's notifications where it has them and
// they aren't decided; "phone" on a phone, which has none, the phone's own alerts on My account ("Not now" kept, "phone_answered");
// else "".
function notify_offer( setting, state, missed, is_mobile, phone_answered )
{
   if( !missed )
      return "";

   if( notify_offer_bar( setting, state ) )
      return "desktop";

   return ( is_mobile && !phone_answered ) ? "phone" : "";
}

// NOTE: The keys kept by PIN before then - let go by the sign in, as it lists the saved accounts.
function pin_keyed_leftovers( keys )
{
   return ( keys || [ ] ).filter( function( key ) { return /^cws\.(dismissed|emoji_recent)_[0-9]{5}$/.test( String( key ) ); } );
}

const c_retain_none = "none";
const c_retain_access = "access";
const c_retain_full = "full";

// NOTE: What the box shows for an account already used here - its current state, rather than a
// default that would silently forget it at the next sign in.
function retain_mode_of( stored, access, has_hash )
{
   if( ( access === "" ) || ( parse_access_list( stored ).indexOf( access ) < 0 ) )
      return c_retain_none;

   return has_hash ? c_retain_full : c_retain_access;
}

// NOTE: What a sign in does with the choice: the saved list to store ("list", null to remove the
// key) and whether to keep the password hash ("keep_hash" - otherwise it is removed). A hash is
// kept only when there is one to keep.
function plan_retain_choice( stored, access, mode, hashed )
{
   var entries = parse_access_list( stored );

   var pos = entries.indexOf( access );

   if( mode === c_retain_none )
   {
      if( pos >= 0 )
         entries.splice( pos, 1 );

      return { list: format_access_list( entries ), keep_hash: false };
   }

   if( pos < 0 )
      entries.push( access );

   return { list: format_access_list( entries ), keep_hash: ( ( mode === c_retain_full ) && ( hashed !== "" ) ) };
}

// NOTE: Room names are validated server side by "irc_add_room". Checking the
// same rules here lets the form report a problem before a round trip.
function is_valid_room_name( name )
{
   if( !name || ( name.length < 5 ) || ( name.length > 50 ) )
      return false;

   if( !/^[a-zA-Z][-+&()' a-zA-Z0-9]+$/.test( name ) )
      return false;

   if( !/[)a-zA-Z0-9]$/.test( name ) )
      return false;

   if( ( name.indexOf( "&&" ) >= 0 ) || ( name.indexOf( "()" ) >= 0 )
    || ( name.indexOf( "''" ) >= 0 ) || ( name.indexOf( "  " ) >= 0 ) )
      return false;

   var opens = ( name.match( /\(/g ) || [ ] ).length;
   var closes = ( name.match( /\)/g ) || [ ] ).length;

   if( ( opens > 1 ) || ( closes > 1 ) || ( opens !== closes ) )
      return false;

   if( ( opens === 1 ) && ( name.indexOf( ")" ) < name.indexOf( "(" ) ) )
      return false;

   return true;
}

// NOTE: Which of the rules a room's name breaks, in plain words - the first of them - or "" if none (2026-11-04: the room
// dialog said only "That name does not satisfy the room name rules"). The same rules as "is_valid_room_name( )".
function room_name_problem( name )
{
   var text = String( name || "" ).trim( );

   if( text === "" )
      return "Give the room a name.";

   if( text.length < 5 )
      return "At least 5 characters.";

   if( text.length > 50 )
      return "At most 50 characters.";

   if( !/^[a-zA-Z]/.test( text ) )
      return "Start it with a letter.";

   var bad = text.match( /[^-+&()' a-zA-Z0-9]/ );

   if( bad )
      return "Only letters, digits, spaces and - + & ( ) ' - not \"" + bad[ 0 ] + "\".";

   if( !/[)a-zA-Z0-9]$/.test( text ) )
      return "End it with a letter, a digit or a closing bracket.";

   if( text.indexOf( "  " ) >= 0 )
      return "Only one space between words.";

   if( ( text.indexOf( "&&" ) >= 0 ) || ( text.indexOf( "''" ) >= 0 ) )
      return "No && or '' together.";

   if( text.indexOf( "()" ) >= 0 )
      return "No empty brackets.";

   return is_valid_room_name( text ) ? "" : "One pair of brackets at most, opened before it is closed.";
}

// NOTE: What is wrong with the room dialog, by its part - { name, people }, "" for each that is fine. "mode" as the dialog's: a
// room created ("create", the name needed, inviting anyone left to choose), renamed ("rename"), people invited ("invite", one at
// least), or a direct message started ("dm", one person). "chosen" - how many people are ticked.
function room_dialog_problems( mode, name, chosen )
{
   var problems = { name: "", people: "" };

   if( ( mode === "create" ) || ( mode === "rename" ) )
      problems.name = room_name_problem( name );

   if( ( mode === "invite" ) && !chosen )
      problems.people = "Choose at least one person to invite.";

   if( mode === "dm" )
   {
      if( !chosen )
         problems.people = "Choose who to message.";
      else if( chosen > 1 )
         problems.people = "A direct message is with one person - for more, create a room.";
   }

   return problems;
}

// NOTE: Usernames are validated by "irc_join" using the same shape.
function is_valid_username( name )
{
   if( !name || ( name.length < 3 ) || ( name.length > 12 ) )
      return false;

   if( !/^[a-z][-a-z0-9]+$/.test( name ) )
      return false;

   if( !/[a-z0-9]$/.test( name ) )
      return false;

   return ( name.indexOf( "--" ) < 0 );
}

// ====================================================================
// Formatting - colour and style in messages (2026-10-15; "Message Formatting Design")
// ====================================================================

// NOTE: The console's shorthand, from its IRC's "ansi.cin": "%R%" and the like typed in a message, each a change to the
// style in force, and "%N%" ending everything. A letter a text colour, "L" and a letter lighter, "O" and a letter a
// background, "B" bold - with a letter, bold in that colour. The letters in ANSI order - 30 is "K", 31 "R" and so on.
const c_format_colours = [ "K", "R", "G", "O", "A", "P", "C", "W" ];

const c_format_codes = ( function( )
{
   var codes = { B: { b: true }, I: { i: true }, S: { s: true }, U: { u: true }, BI: { b: true, i: true }, N: { reset: true } };

   c_format_colours.forEach( function( c )
   {
      codes[ c ] = { fg: c };
      codes[ "L" + c ] = { fg: "L" + c };
      codes[ "O" + c ] = { bg: "O" + c };
      codes[ "B" + c ] = { b: true, fg: c };
   } );

   return codes;
} )( );

const c_format_keys = [ "b", "i", "s", "u", "fg", "bg" ];

const c_format_escape = "\u001b";

function format_token_pattern( )
{
   return /%([A-Z]{1,2})%/g;
}

// NOTE: The escapes for one of the console's codes, as "ansi.cin" writes them - "BR" is bold, then red.
function format_code_escapes( code )
{
   var change = c_format_codes[ code ];
   var csi = c_format_escape + "[";

   if( !change )
      return "";

   if( change.reset )
      return csi + "0m";

   var out = "";

   if( change.b )
      out += csi + "1m";

   if( change.i )
      out += csi + "3m";

   if( change.s )
      out += csi + "9m";

   if( change.u )
      out += csi + "4m";

   if( change.fg )
      out += csi + ( ( ( change.fg.length === 2 ) ? 90 : 30 ) + c_format_colours.indexOf( change.fg.slice( -1 ) ) ) + "m";

   if( change.bg )
      out += csi + ( 40 + c_format_colours.indexOf( change.bg.slice( -1 ) ) ) + "m";

   return out;
}

// NOTE: What is typed, as it is sent - each of the console's codes as its escapes; anything else between "%" left as typed.
function shorthand_to_ansi( text )
{
   return String( text || "" ).replace( format_token_pattern( ), function( whole, code )
   {
      return c_format_codes[ code ] ? format_code_escapes( code ) : whole;
   } );
}

// NOTE: Whether what is typed holds any of the console's codes - the preview shows only then.
function has_shorthand_codes( text )
{
   var pattern = format_token_pattern( );
   var m;

   while( ( m = pattern.exec( String( text || "" ) ) ) !== null )
   {
      if( c_format_codes[ m[ 1 ] ] )
         return true;
   }

   return false;
}

// NOTE: One SGR sequence's numbers applied to a style - a new style, the old one left alone. Only what can be drawn: bold,
// italics, underline, strikethrough, the 16 colours and 8 backgrounds, and their ends. 256 colours and true colour are
// passed over, numbers and all; blink, reverse and the like are not drawn. A number can carry its own details after ":" -
// "4:3" a curly underline, "38:2::1:2:3" a colour - and they stay with it (found by review).
function format_apply_sgr( style, params )
{
   var next = Object.assign( { }, style );
   var list = ( params === "" ) ? [ "0" ] : params.split( ";" );

   for( var k = 0; k < list.length; k++ )
   {
      var parts = list[ k ].split( ":" );
      var n = ( parts[ 0 ] === "" ) ? 0 : parseInt( parts[ 0 ], 10 );

      if( n === 0 )
         next = { };
      else if( n === 1 )
         next.b = true;
      else if( n === 3 )
         next.i = true;
      else if( ( n === 4 ) && ( parts[ 1 ] === "0" ) )
         delete next.u;
      else if( n === 4 )
         next.u = true;
      else if( n === 9 )
         next.s = true;
      else if( n === 22 )
         delete next.b;
      else if( n === 23 )
         delete next.i;
      else if( n === 24 )
         delete next.u;
      else if( n === 29 )
         delete next.s;
      else if( ( n >= 30 ) && ( n <= 37 ) )
         next.fg = c_format_colours[ n - 30 ];
      else if( ( n >= 90 ) && ( n <= 97 ) )
         next.fg = "L" + c_format_colours[ n - 90 ];
      else if( n === 39 )
         delete next.fg;
      else if( ( n >= 40 ) && ( n <= 47 ) )
         next.bg = "O" + c_format_colours[ n - 40 ];
      else if( ( n >= 100 ) && ( n <= 107 ) )
         next.bg = "O" + c_format_colours[ n - 100 ];
      else if( n === 49 )
         delete next.bg;
      else if( ( ( n === 38 ) || ( n === 48 ) || ( n === 58 ) ) && ( parts.length === 1 ) )
         k += ( list[ k + 1 ] === "5" ) ? 2 : ( ( list[ k + 1 ] === "2" ) ? 4 : 0 );
   }

   return next;
}

// NOTE: A message as it is stored - with real escapes, from the console or from here - as characters, each with its style.
// Only the colour and style sequences count; **every other escape is dropped, never drawn** - moving the cursor, clearing
// the screen, a window's title, a link - and so is every other control character but a line break and a tab, and the
// characters that turn text to run the other way (found by review).
function format_ansi_chars( text )
{
   var value = String( text || "" );
   var chars = [ ];
   var style = { };
   var i = 0;

   while( i < value.length )
   {
      var ch = value[ i ];

      if( ch === c_format_escape )
      {
         var next = value[ i + 1 ];

         if( next === "[" )
         {
            var csi = /^\u001b\[([0-9;:?<=>]*)([ -\/]*)([@-~])/.exec( value.slice( i ) );

            if( !csi )
            {
               i += 2;

               continue;
            }

            // NOTE: Only a plain SGR is a style - none with a private marker ("?", "<", "=", ">") or an intermediate.
            if( ( csi[ 3 ] === "m" ) && ( csi[ 2 ] === "" ) && /^[0-9;:]*$/.test( csi[ 1 ] ) )
               style = format_apply_sgr( style, csi[ 1 ] );

            i += csi[ 0 ].length;

            continue;
         }

         // NOTE: The strings - OSC (a title, a link), DCS, SOS, PM and APC - up to their end, ST, or a bell for an OSC. One
         // never ended drops only its opening, so it cannot hide the rest of the message.
         if( ( next !== undefined ) && ( "]PX^_".indexOf( next ) >= 0 ) )
         {
            var st = value.indexOf( c_format_escape + "\\", i + 2 );
            var bell = ( next === "]" ) ? value.indexOf( "\u0007", i + 2 ) : -1;

            if( ( bell >= 0 ) && ( ( st < 0 ) || ( bell < st ) ) )
               i = bell + 1;
            else if( st >= 0 )
               i = st + 2;
            else
               i += 2;

            continue;
         }

         // NOTE: Any other escape - its intermediates (" " to "/") and its final character ("0" to "~"), as "ESC 7" or
         // "ESC ( B"; an escape before anything else is dropped alone.
         var other = /^\u001b[ -\/]*[0-~]/.exec( value.slice( i, i + 16 ) );

         i += other ? other[ 0 ].length : 1;

         continue;
      }

      var code = ch.charCodeAt( 0 );

      if( ( ( code < 32 ) && ( ch !== "\n" ) && ( ch !== "\t" ) ) || ( code === 127 ) || ( ( code >= 0x80 ) && ( code <= 0x9f ) )
       || ( ( code >= 0x202a ) && ( code <= 0x202e ) ) || ( ( code >= 0x2066 ) && ( code <= 0x2069 ) ) )
      {
         ++i;

         continue;
      }

      chars.push( { ch: ch, style: style } );

      ++i;
   }

   return chars;
}

// NOTE: What is typed - the console's shorthand - as characters, each with its style and where it sits in the text. A "%..%" that is
// not one of its codes stays as text.
function format_shorthand_chars( text )
{
   var value = String( text || "" );
   var chars = [ ];
   var style = { };
   var at = 0;
   var pattern = format_token_pattern( );
   var m;

   function take( from, to )
   {
      for( var k = from; k < to; k++ )
         chars.push( { ch: value[ k ], raw: k, style: style } );
   }

   while( ( m = pattern.exec( value ) ) !== null )
   {
      var change = c_format_codes[ m[ 1 ] ];

      if( !change )
         continue;

      take( at, m.index );

      if( change.reset )
         style = { };
      else
      {
         style = Object.assign( { }, style, change );

         delete style.reset;
      }

      at = pattern.lastIndex;
   }

   take( at, value.length );

   return chars;
}

function format_same_style( a, b )
{
   return c_format_keys.every( function( k ) { return ( a[ k ] || "" ) === ( b[ k ] || "" ); } );
}

// NOTE: Runs of characters with one style - what is drawn, a span each. A style is { b, i, s, u, fg, bg }, only what is on.
function format_pieces_of( chars )
{
   var pieces = [ ];

   chars.forEach( function( c )
   {
      var last = pieces[ pieces.length - 1 ];

      if( last && format_same_style( last.style, c.style ) )
         last.text += c.ch;
      else
         pieces.push( { text: c.ch, style: c.style } );
   } );

   return pieces.map( function( piece )
   {
      var style = { };

      c_format_keys.forEach( function( k ) { if( piece.style[ k ] ) style[ k ] = piece.style[ k ]; } );

      return { text: piece.text, style: style };
   } );
}

// NOTE: A stored message, to draw.
function format_pieces( text )
{
   return format_pieces_of( format_ansi_chars( text ) );
}

// NOTE: What is typed, to preview.
function format_shorthand_pieces( text )
{
   return format_pieces_of( format_shorthand_chars( text ) );
}

// NOTE: A stored message's words alone - for the places that show plain text: the pinned line, announcements, Home.
function strip_format( text )
{
   return format_ansi_chars( text ).map( function( c ) { return c.ch; } ).join( "" );
}

// NOTE: Whether going from one style to another only adds - nothing stops, so no "%N%" is needed.
function format_only_adds( from, to )
{
   return c_format_keys.every( function( k ) { return !from[ k ] || ( from[ k ] === to[ k ] ); } );
}

// NOTE: The codes that take "base" to "style", with the console's combined codes where they fit - bold in a colour, bold italics.
function format_codes_for( style, base )
{
   var want = { };
   var out = [ ];

   c_format_keys.forEach( function( k ) { if( style[ k ] && ( style[ k ] !== base[ k ] ) ) want[ k ] = style[ k ]; } );

   if( want.b && want.fg && ( want.fg.length === 1 ) )
   {
      out.push( "B" + want.fg );

      delete want.b;
      delete want.fg;
   }
   else if( want.b && want.i )
   {
      out.push( "BI" );

      delete want.b;
      delete want.i;
   }

   [ [ "b", "B" ], [ "fg", null ], [ "i", "I" ], [ "s", "S" ], [ "u", "U" ], [ "bg", null ] ].forEach( function( pair )
   {
      if( want[ pair[ 0 ] ] )
         out.push( pair[ 1 ] || want[ pair[ 0 ] ] );
   } );

   return out.map( function( code ) { return "%" + code + "%"; } ).join( "" );
}

// NOTE: Characters written out as the console's shorthand - codes only where the style changes, and where anything stops "%N%" and
// the codes still wanted (its one off code - 2026-10-15); "%N%" at the end if anything is still on. "raw" is where each
// character landed - for keeping the same words selected.
function format_serialise( chars )
{
   var text = "";
   var current = { };
   var raw = [ ];

   chars.forEach( function( c )
   {
      if( !format_same_style( current, c.style ) )
      {
         text += format_only_adds( current, c.style ) ? format_codes_for( c.style, current ) : "%N%" + format_codes_for( c.style, { } );

         current = c.style;
      }

      raw.push( text.length );

      text += c.ch;
   } );

   if( c_format_keys.some( function( k ) { return current[ k ]; } ) )
      text += "%N%";

   return { text: text, raw: raw };
}

// NOTE: A stored message as the console's shorthand, to edit - the box never holds an escape.
function ansi_to_shorthand( text )
{
   return format_serialise( format_ansi_chars( text ) ).text;
}

// NOTE: A format button on the picked characters - each given a style of its own. A style every one has already comes off.
function format_restyle_picked( picked, change )
{
   if( change.clear )
      picked.forEach( function( c ) { c.style = { }; } );
   else
   {
      var key = change.flag || ( change.fg ? "fg" : "bg" );
      var value = change.flag ? true : ( change.fg || change.bg );
      var all = picked.every( function( c ) { return c.style[ key ] === value; } );

      picked.forEach( function( c )
      {
         c.style = Object.assign( { }, c.style );

         if( all )
            delete c.style[ key ];
         else
            c.style[ key ] = value;
      } );
   }
}

// NOTE: Each style every picked character has; for a colour, the one they all share.
function format_shared_style( picked )
{
   var shared = { };

   if( picked.length === 0 )
      return shared;

   c_format_keys.forEach( function( k )
   {
      var first = picked[ 0 ].style[ k ];

      if( first && picked.every( function( c ) { return c.style[ k ] === first; } ) )
         shared[ k ] = first;
   } );

   return shared;
}

function format_plain_index( chars, raw )
{
   var n = 0;

   while( ( n < chars.length ) && ( chars[ n ].raw < raw ) )
      ++n;

   return n;
}

// NOTE: A format button on the selected words ("start" to "end" in what is typed) - "change" is { flag: "b" }, { fg: "R" },
// { bg: "OR" } or { clear: true }. A style every selected character has already comes off. The whole text is written out
// again, the same words selected; null when no words are selected, or the codes would not read back as meant.
function format_restyle( text, start, end, change )
{
   var chars = format_shorthand_chars( text );
   var from = format_plain_index( chars, start );
   var to = format_plain_index( chars, end );

   if( from >= to )
      return null;

   format_restyle_picked( chars.slice( from, to ), change );

   var out = format_serialise( chars );

   // NOTE: Typed text ending in "%" and capitals can join a code written after it into one of the console's codes - "x%R" then "%B%" reads
   // "%R%B%" - and the shorthand has no way round that, so the bar does nothing rather than change the message (found by
   // review).
   var reread = format_shorthand_chars( out.text );

   var changed = ( reread.length !== chars.length ) || reread.some( function( c, k )
   {
      return ( c.ch !== chars[ k ].ch ) || !format_same_style( c.style, chars[ k ].style );
   } );

   if( changed )
      return null;

   return { text: out.text, start: out.raw[ from ], end: out.raw[ to - 1 ] + 1 };
}

// NOTE: Which buttons show pressed - each style every selected character has; for a colour, the one they all share.
function format_selection_style( text, start, end )
{
   var chars = format_shorthand_chars( text );

   return format_shared_style( chars.slice( format_plain_index( chars, start ), format_plain_index( chars, end ) ) );
}

// NOTE: The styled message box (2026-10-18) - with Codes off the box holds the words alone, and their styles are kept
// beside them, a character each ({ ch, style }, as "format_ansi_chars( )" gives). These go between that and what is sent,
// what Codes shows, and what a change to the box does to it. A place in the box is a place in these characters.

function format_styled_of( chars )
{
   return chars.map( function( c ) { return { ch: c.ch, style: c.style }; } );
}

// NOTE: A stored message - one being edited - as the box's words and styles.
function format_styled_from_ansi( text )
{
   return format_styled_of( format_ansi_chars( text ) );
}

// NOTE: What was typed with Codes on, as the box's words and styles once it is turned off.
function format_styled_from_shorthand( text )
{
   return format_styled_of( format_shorthand_chars( text ) );
}

function format_styled_text( chars )
{
   return chars.map( function( c ) { return c.ch; } ).join( "" );
}

// NOTE: As "trim( )" does the words - the spaces and line breaks at either end dropped, with their styles.
function format_styled_trim( chars )
{
   var from = 0;
   var to = chars.length;

   while( ( from < to ) && /\s/.test( chars[ from ].ch ) )
      ++from;

   while( ( to > from ) && /\s/.test( chars[ to - 1 ].ch ) )
      --to;

   return chars.slice( from, to );
}

// NOTE: As it is sent - the escapes written from the styles, with the same codes and the same one off code as the console's shorthand
// ("format_serialise( )"). Never through the shorthand, so words typed with a "%" stay words: a typed "%R%" is not red.
function format_styled_to_ansi( chars )
{
   var text = "";
   var current = { };

   chars.forEach( function( c )
   {
      if( !format_same_style( current, c.style ) )
      {
         text += shorthand_to_ansi( format_only_adds( current, c.style )
          ? format_codes_for( c.style, current ) : "%N%" + format_codes_for( c.style, { } ) );

         current = c.style;
      }

      text += c.ch;
   } );

   if( c_format_keys.some( function( k ) { return current[ k ]; } ) )
      text += shorthand_to_ansi( "%N%" );

   return text;
}

// NOTE: What Codes shows - the console's shorthand. A "%R%" typed as words becomes its code here, as it always has (its shorthand has
// no way to write one as words).
function format_styled_to_shorthand( chars )
{
   return format_serialise( chars ).text;
}

// NOTE: The box's words changed - typed, deleted, pasted, an emoji put in - and the styles follow. What is the same before and
// after keeps its style; what came in between takes the style of the character before it, as a word processor does. "caret",
// where the cursor is after the change, says where the change ended - without it, deleting the first of two like characters
// took the second's style away (found by review). Neither end falls inside an emoji's pair of characters.
function format_styled_edit( chars, text, caret )
{
   var old = format_styled_text( chars );
   var now = String( text || "" );
   var max = Math.min( old.length, now.length );
   var same_before = 0;
   var same_after = 0;

   var after_caret = ( typeof caret === "number" ) ? now.length - caret : -1;

   if( ( after_caret >= 0 ) && ( after_caret <= old.length ) && ( old.slice( old.length - after_caret ) === now.slice( caret ) ) )
   {
      same_after = after_caret;

      while( ( same_before < max - same_after ) && ( old[ same_before ] === now[ same_before ] ) )
         ++same_before;
   }
   else
   {
      while( ( same_before < max ) && ( old[ same_before ] === now[ same_before ] ) )
         ++same_before;

      while( ( same_after < max - same_before ) && ( old[ old.length - 1 - same_after ] === now[ now.length - 1 - same_after ] ) )
         ++same_after;
   }

   if( ( same_before > 0 ) && /[\ud800-\udbff]/.test( now[ same_before - 1 ] ) )
      --same_before;

   if( ( same_after > 0 ) && /[\udc00-\udfff]/.test( now[ now.length - same_after ] ) )
      --same_after;

   var style = ( same_before > 0 ) ? chars[ same_before - 1 ].style : { };
   var added = [ ];

   for( var k = same_before; k < now.length - same_after; k++ )
      added.push( { ch: now[ k ], style: style } );

   return chars.slice( 0, same_before ).concat( added, chars.slice( old.length - same_after ) );
}

// NOTE: A format button on the selected words in the styled box - "change" as for "format_restyle( )", "start" and "end"
// places in the words. New characters, the same words; null when nothing is selected.
function format_styled_restyle( chars, start, end, change )
{
   if( start >= end )
      return null;

   var out = format_styled_of( chars );

   format_restyle_picked( out.slice( start, end ), change );

   return out;
}

function format_styled_shared( chars, start, end )
{
   return format_shared_style( chars.slice( start, end ) );
}

// NOTE: Undo in the styled box (2026-10-18) - the browser's own undo knows only the words, so a format change was not
// in it, and a deleted red word came back plain. The box keeps its own: each state the words, their styles and the selection,
// "at" the one showing. Typing joins the state before it while it carries on - within a second, next to where the last
// typing was, and not the first space or line after a word - so one undo takes back a burst, as a browser's does.
const c_format_history_join_ms = 1000;
const c_format_history_most = 200;

function format_history( chars, start, end )
{
   return { states: [ { chars: chars, start: start, end: end } ], at: 0, kind: "", time: 0 };
}

function format_styled_same( a, b )
{
   return ( a.length === b.length ) && a.every( function( c, k ) { return ( c.ch === b[ k ].ch ) && format_same_style( c.style, b[ k ].style ); } );
}

// NOTE: A change to the box - "kind" is "type" for typing, "format" for the bar, anything else for the rest (a paste, an emoji,
// a message put in to edit). Returns the history with it; a change that changes nothing only moves the selection.
function format_history_record( history, chars, start, end, kind, time )
{
   var current = history.states[ history.at ];

   if( format_styled_same( current.chars, chars ) )
      return format_history_select( history, start, end );

   // NOTE: What was typed, if anything - the first space or line typed after a word starts a state of its own.
   var added = ( start > current.start ) ? format_styled_text( chars ).slice( current.start, start ) : "";
   var after_word = ( current.start > 0 ) && !/\s/.test( current.chars[ current.start - 1 ] ? current.chars[ current.start - 1 ].ch : " " );

   var joins = ( kind === "type" ) && ( history.kind === "type" ) && ( time - history.time < c_format_history_join_ms )
    && ( history.at === history.states.length - 1 ) && ( Math.abs( start - current.start ) <= 2 ) && !( /\s/.test( added ) && after_word );

   var states = history.states.slice( 0, history.at + ( joins ? 0 : 1 ) );

   states.push( { chars: chars, start: start, end: end } );

   if( states.length > c_format_history_most )
      states = states.slice( states.length - c_format_history_most );

   return { states: states, at: states.length - 1, kind: kind, time: time };
}

// NOTE: The selection moved, nothing else - kept, so an undo puts the cursor back where the typing began.
function format_history_select( history, start, end )
{
   var states = history.states.slice( );

   states[ history.at ] = { chars: states[ history.at ].chars, start: start, end: end };

   return { states: states, at: history.at, kind: history.kind, time: history.time };
}

// NOTE: One back, or one forward - the history and the state to show; null when there is none.
function format_history_undo( history )
{
   if( history.at === 0 )
      return null;

   return { history: { states: history.states, at: history.at - 1, kind: "", time: 0 }, state: history.states[ history.at - 1 ] };
}

function format_history_redo( history )
{
   if( history.at >= history.states.length - 1 )
      return null;

   return { history: { states: history.states, at: history.at + 1, kind: "", time: 0 }, state: history.states[ history.at + 1 ] };
}

// ---- Calls (2026-11-13: peer to peer, in a direct message, "the P2P style initially") - set up with sealed messages in the
// conversation: an offer, its answer, an end or a decline. Each a line "<marker>call <id> <at> <from> <kind> <part>/<parts>[ <data>]":
// "id" eight hex digits, "at" the Unix seconds it was sent, "from" who sent it, "data" the call's description compressed and in base64
// - split over as many messages as it needs (compress and split), as a sealed message is at most 1,000 bytes ("c_sealed_most_bytes").
// "busy" is a decline from someone already in a call; an end's data is how long the call lasted, in seconds - none if it never connected.
// NOTE: "from" is sealed with the rest - either of the two could seal any of it, so the sender the node names is not enough: it could
// name the one called as sending the caller's own offer, ringing the caller's other devices (found by review, 2026-11-14).

const c_call_prefix = "☎call ";
const c_call_chunk_chars = 900;
const c_call_most_parts = 12;

// NOTE: How long a call's messages count - an offer older than this is not rung, nor an answer taken.
const c_call_fresh_seconds = 90;

// NOTE: An end's data for a call that never connected - drawn as such, not as a call not answered (found by review, 2026-11-14).
const c_call_end_failed = "failed";

// NOTE: An end's data for a call given up for the other's, the two having called each other at once (2026-11-17) - not drawn:
// the call that went ahead has the conversation's line.
const c_call_end_crossed = "crossed";

// NOTE: "renew" and "renewed" - the caller's new description once the connection was lost (a phone moving from WiFi to 4G, say), and
// the answer to it, keeping the call (2026-11-17).
const c_call_pattern = new RegExp( "^☎call ([0-9a-f]{8}) ([0-9]{10}) ([-a-z0-9]{3,12}) (offer|answer|end|decline|busy|renew|renewed) "
 + "([0-9]{1,2})/([0-9]{1,2})(?: ([A-Za-z0-9+/=]+))?$" );

// NOTE: How far the time sealed in a call's message may be from when the node posted it - a device's own clock may be off by this
// much. A message re-posted by the node long after it was sealed is not taken (found by review, 2026-11-17: an old offer posted
// again rang, and could even take the place of a call being made).
const c_call_sealed_drift_seconds = 3600;

// NOTE: The texts to seal and send, in order - "from" the one sending them.
function call_messages( id, at, from, kind, data )
{
   var text = String( data || "" );
   var chunks = [ ];

   for( var i = 0; i < text.length; i += c_call_chunk_chars )
      chunks.push( text.substring( i, i + c_call_chunk_chars ) );

   if( chunks.length === 0 )
      chunks.push( "" );

   return chunks.map( function( chunk, index )
   {
      return c_call_prefix + id + " " + at + " " + from + " " + kind + " " + ( index + 1 ) + "/" + chunks.length + ( ( chunk !== "" ) ? " " + chunk : "" );
   } );
}

// NOTE: One of a call's messages, opened - { id, at, from, kind, part, parts, data } - or null if it is not one.
function parse_call_message( text )
{
   var match = c_call_pattern.exec( String( text || "" ) );

   if( match === null )
      return null;

   var part = parseInt( match[ 5 ], 10 );
   var parts = parseInt( match[ 6 ], 10 );

   if( ( part < 1 ) || ( part > parts ) || ( parts > c_call_most_parts ) )
      return null;

   return { id: match[ 1 ], at: parseInt( match[ 2 ], 10 ), from: match[ 3 ], kind: match[ 4 ], part: part, parts: parts, data: match[ 7 ] || "" };
}

function is_call_message( text )
{
   return parse_call_message( text ) !== null;
}

// NOTE: When a message was posted, in Unix seconds by the node's own clock - its unique (seconds with a three-digit count after them,
// "parse_message_line( )"); "at" - the time sealed in it, by the sender's clock - for one without.
function call_message_seconds( unique, at )
{
   return /^[0-9]{13}$/.test( String( unique || "" ) ) ? Math.floor( Number( unique ) / 1000 ) : at;
}

// NOTE: The calls in "opened" - [ { sender, text, unique } ] opened from the direct message between "me" and "other", oldest first -
// posted within "c_call_fresh_seconds" of "now" (Unix seconds by the node's clock), as { <id>: { id, caller, at, offer, answer, ended,
// declined, busy, renew, renew_at, renewed, renewed_at } }. "offer", "answer", "renew" and "renewed" are the data joined once every part
// is there, else "" - the latest renewal and its answer ("renew_at", "renewed_at" - when each was sealed). Only a call begun by an offer
// is taken, from either of the two; its renewals from the caller alone; its answer, decline, busy and renewals' answers only from the
// other of them, its end from either. Each sent by whom it says, sealed. The call "keep" - one going - is taken however long ago it
// began (found by review, 2026-11-14: a hang up after 90 seconds went unseen).
//
// How long ago is by when the node posted each, not the time the sender sealed in it (2026-11-17: two clocks more than 90 s
// apart, and a call never rang) - "now" is the node's time too ("call_now( )").
function call_states( opened, me, other, now, keep )
{
   var calls = { };
   var pieces = { };

   ( opened || [ ] ).forEach( function( message )
   {
      var call = parse_call_message( message.text );

      if( ( call === null ) || ( call.from !== message.sender ) || ( ( message.sender !== me ) && ( message.sender !== other ) ) )
         return;

      var state = calls[ call.id ];
      var posted = call_message_seconds( message.unique, call.at );

      if( Math.abs( posted - call.at ) > c_call_sealed_drift_seconds )
         return;

      if( ( call.id !== keep ) && ( Math.abs( now - ( state ? state.at : posted ) ) > c_call_fresh_seconds ) )
         return;

      if( call.kind === "offer" )
      {
         if( !state )
            state = calls[ call.id ] = { id: call.id, caller: message.sender, at: posted, offer: "", answer: "", ended: false, declined: false,
             busy: false, renew: "", renew_at: 0, renewed: "", renewed_at: 0 };
         else if( state.caller !== message.sender )
            return;
      }
      else if( !state )
         return;
      else if( ( call.kind !== "end" ) && ( ( message.sender === state.caller ) !== ( call.kind === "renew" ) ) )
         return;

      if( call.kind === "end" )
      {
         state.ended = true;

         return;
      }

      if( ( call.kind === "decline" ) || ( call.kind === "busy" ) )
      {
         state[ ( call.kind === "busy" ) ? "busy" : "declined" ] = true;

         return;
      }

      // NOTE: Each answer's parts its own - two devices answering together are not joined into one (found by review, 2026-11-14).
      var key = call.id + " " + call.kind + " " + call.at;
      var piece = pieces[ key ];

      if( !piece || ( piece.parts !== call.parts ) )
         piece = pieces[ key ] = { parts: call.parts, got: { }, count: 0 };

      if( !piece.got.hasOwnProperty( call.part ) )
      {
         piece.got[ call.part ] = call.data;
         piece.count++;
      }

      if( piece.count === piece.parts )
      {
         var joined = "";

         for( var i = 1; i <= piece.parts; i++ )
            joined += piece.got[ i ];

         // NOTE: A renewal, or its answer, only if it is the latest yet - an older one complete later is not taken over it.
         if( ( call.kind === "renew" ) || ( call.kind === "renewed" ) )
         {
            if( call.at < state[ call.kind + "_at" ] )
               return;

            state[ call.kind + "_at" ] = call.at;
         }

         state[ call.kind ] = joined;
      }
   } );

   return calls;
}

// NOTE: A call through the node's LiveKit (2026-12-01: every call where the node has it, agreed 2026-11-25) - its offer carries the
// call's own media key in place of a description: "=" and the key, 32 bytes in base64 (a description, compressed in base64, never
// starts with "="). Its answer is "=" alone - there is nothing to describe; the two meet in the LiveKit room the node names for their
// direct message.
//
// A voice call (2026-12-09, the call menu) has the mark twice - "==" and the key - so the one called answers with the microphone
// alone. Peer to peer, a voice call's description has no video in it ("call_description_voice( )").
const c_call_livekit_mark = "=";

function call_livekit_offer( key, voice )
{
   return c_call_livekit_mark + ( voice ? c_call_livekit_mark : "" ) + key;
}

// NOTE: The media key in a LiveKit call's offer - "" for a description (a call peer to peer), or anything else.
function call_livekit_key( offer )
{
   var data = String( offer || "" );

   if( data.charAt( 0 ) !== c_call_livekit_mark )
      return "";

   var key = data.substring( call_livekit_voice( data ) ? 2 : 1 );

   return /^[A-Za-z0-9+\/]{43}=$/.test( key ) ? key : "";
}

function is_livekit_call_offer( offer )
{
   return String( offer || "" ).charAt( 0 ) === c_call_livekit_mark;
}

// NOTE: Whether a LiveKit call's offer is for a voice call.
function call_livekit_voice( offer )
{
   return String( offer || "" ).substring( 0, 2 ) === c_call_livekit_mark + c_call_livekit_mark;
}

// NOTE: Whether a call's description (peer to peer) is for a voice call - none of its media video.
function call_description_voice( sdp )
{
   return !/^m=video /m.test( String( sdp || "" ) );
}

// NOTE: Whether a call that crosses this one's own is answered at once (2026-12-29) - only if it asks for no more than this one's own did: a
// camera ("video"), or each having the other's address ("direct" - peer to peer).
function call_cross_answers( mine, theirs )
{
   return ( mine.video || !theirs.video ) && ( mine.direct || !theirs.direct );
}

// NOTE: Whether a camera that didn't start ("name" - the browser's error) is worth another try (2027-01-01) - one in use for a moment, or
// slow to start, is; one refused, or not there, isn't.
function call_camera_again( name )
{
   return ( name === "AbortError" ) || ( name === "NotReadableError" );
}

// NOTE: And what is said as the call goes on without it.
function call_no_camera_text( name )
{
   var why = "it couldn't be started";

   if( name === "NotFoundError" )
      why = "none was found";
   else if( name === "NotAllowedError" )
      why = "the browser didn't allow it";
   else if( name === "NotReadableError" )
      why = "another app may be using it";

   return "In the call without your camera - " + why + ".";
}

// NOTE: What a ringing call says (2026-12-09) - a voice or a video call ("voice" null while not yet known: "<name> is calling"), and
// "peer to peer" where it is on a node that has LiveKit (2026-12-08: each then has the other's address, so the ring says so).
function call_ring_text( other, voice, p2p )
{
   var said = ( voice === null ) ? other + " is calling" : ( voice ? "Voice call from " : "Video call from " ) + other;

   return said + ( p2p ? " - peer to peer" : "" );
}

// NOTE: What the caller sees while it rings - peer to peer said (2026-12-09: kept as chosen until sign out, so it is seen to be on), and
// that their phone was rung too.
function call_calling_text( other, p2p, rung )
{
   return "Calling " + other + "…" + ( p2p ? " - peer to peer" : "" ) + ( rung ? " - ringing their phone too" : "" );
}

// NOTE: The call menu's two choices (2026-12-09) - to begin a call, or to join a room's call going.
function call_menu_texts( going )
{
   return going ? { voice: "Join with voice", video: "Join with video" } : { voice: "Voice call", video: "Video call" };
}

// NOTE: Whether one in the call's LiveKit room is "who" - by the name the node gave it, or its identity ("<name>#<device>").
function call_participant_is( identity, name, who )
{
   return ( who !== "" ) && ( ( String( name || "" ) === who ) || ( String( identity || "" ).split( "#" )[ 0 ] === who ) );
}

// NOTE: A call's message as a line in the conversation - its offer's first part as the call, a decline, being busy, and its end with
// how long it lasted; "" for the rest, which are not shown. "call" as "parse_call_message( )" gives it.
function call_line_text( call )
{
   if( call === null )
      return "";

   if( call.kind === "offer" )
      return ( call.part === 1 ) ? "Call" : "";

   if( call.kind === "decline" )
      return "Declined the call";

   if( call.kind === "busy" )
      return "Was on another call";

   if( call.kind === "end" )
   {
      if( call.data === c_call_end_failed )
         return "Call couldn't connect";

      if( call.data === c_call_end_crossed )
         return "";

      return /^[0-9]+$/.test( call.data ) ? "Call ended · " + call_elapsed_text( parseInt( call.data, 10 ) ) : "Call not answered";
   }

   return "";
}

// NOTE: A call's length so far, as "m:ss" - or "h:mm:ss" from an hour.
function call_elapsed_text( seconds )
{
   var total = Math.max( 0, Math.floor( seconds ) );
   var hours = Math.floor( total / 3600 );
   var minutes = Math.floor( ( total % 3600 ) / 60 );
   var rest = total % 60;
   var two = function( n ) { return ( n < 10 ? "0" : "" ) + n; };

   return ( hours > 0 ) ? ( hours + ":" + two( minutes ) + ":" + two( rest ) ) : ( minutes + ":" + two( rest ) );
}

// NOTE: Which of a conversation's call ends repeat one already there - "ids" the call id of each end, oldest first - as true for each
// to hide. Each side can send an end for the same call (both hanging up at once, or one giving the call up as lost before the other's
// end was seen), so only the first is shown (2026-12-21).
function call_ends_repeated( ids )
{
   var seen = { };

   return ( ids || [ ] ).map( function( id )
   {
      var repeated = seen.hasOwnProperty( id );

      seen[ id ] = true;

      return repeated;
   } );
}

// NOTE: The node's own call relay (coturn, in the container) as a call's "iceServers", from the node's "relay" answer - its credentials,
// "<expiry>:<username>" then the password, then the relay's address if the node was told it - so nothing is asked of anyone else:
// STUN for each device's address as the world sees it, and TURN to relay the call when the two can't reach each other. With no
// address, the page's own host ("host"). None ("[none]" - the node has no relay - or anything that isn't credentials) and the call is
// tried directly, as before. A fourth line is the relay's port, where it isn't coturn's standard (one shared with LiveKit, say),
// the third then empty if there is no address (2026-11-17) - or "<port>:<TLS port>", the node's "turn_port" setting ("3478:5349"
// unless set otherwise, 2026-11-18), TURN over TLS then offered too. That one at the page's own host, and only where it is a
// name: a relay's certificate is for the node's name, never for an address.
const c_call_relay_port = 3478;

function call_relay_port( text )
{
   var port = /^[0-9]{1,5}$/.test( text ) ? parseInt( text, 10 ) : 0;

   return ( ( port >= 1 ) && ( port <= 65535 ) ) ? port : 0;
}

function call_relay_servers( text, host )
{
   // NOTE: Spaces at a line's ends are read past (2026-12-01: a pasted answer had them).
   var lines = String( text || "" ).replace( /^\s+|\s+$/g, "" ).split( /\r?\n/ ).map( function( line ) { return line.trim( ); } );
   var port = c_call_relay_port;
   var tls_port = 0;
   var page_host = String( host || "" );

   if( ( lines.length < 2 ) || ( lines.length > 4 ) || !/^[0-9]{10}:[-a-z0-9]{3,30}$/.test( lines[ 0 ] )
    || !/^[A-Za-z0-9+\/]{27}=$/.test( lines[ 1 ] ) )
      return [ ];

   if( lines.length === 4 )
   {
      var ports = lines[ 3 ].split( ":" );

      port = call_relay_port( ports[ 0 ] );

      if( ports.length === 2 )
         tls_port = call_relay_port( ports[ 1 ] );

      if( ( port === 0 ) || ( ports.length > 2 ) || ( ( ports.length === 2 ) && ( tls_port === 0 ) ) )
         return [ ];
   }

   if( ( lines.length >= 3 ) && ( lines[ 2 ] !== "" ) )
   {
      if( /^[0-9]{1,3}(\.[0-9]{1,3}){3}$/.test( lines[ 2 ] ) )
         host = lines[ 2 ];
      else if( /^[0-9A-Fa-f:.]*:[0-9A-Fa-f:.]*$/.test( lines[ 2 ] ) )
         host = "[" + lines[ 2 ] + "]";
      else
         return [ ];
   }
   else if( lines.length === 3 )
      return [ ];

   if( !/^(\[[0-9A-Fa-f:.]+\]|[A-Za-z0-9.-]+)$/.test( String( host || "" ) ) )
      return [ ];

   var where = host + ":" + port;

   // NOTE: TURN over TCP too (2026-11-17: a call to a Pixel never connected) - Vanadium, GrapheneOS's browser, allows WebRTC
   // no UDP but through a proxy by default ("Disable non-proxied UDP"), so it reaches the relay over TCP or not at all.
   var servers = [ { urls: "stun:" + where }, { urls: "turn:" + where + "?transport=udp", username: lines[ 0 ], credential: lines[ 1 ] },
    { urls: "turn:" + where + "?transport=tcp", username: lines[ 0 ], credential: lines[ 1 ] } ];

   if( ( tls_port !== 0 ) && /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$/.test( page_host ) && /[A-Za-z]/.test( page_host ) )
      servers.push( { urls: "turns:" + page_host + ":" + tls_port + "?transport=tcp", username: lines[ 0 ], credential: lines[ 1 ] } );

   return servers;
}

// NOTE: Whether a call's description offers any way to reach this device - none when the browser gathered no candidates (2026-12-01:
// one whose WebRTC settings allow none, as a Firefox's did), so the call can't connect from either side.
function call_has_candidates( sdp )
{
   return /^a=candidate:/m.test( String( sdp || "" ) );
}

// ---- Group calls (2026-11-30: through the node's LiveKit, in an encrypted room - "chat_call_group.js"). A call is said in the room
// with messages sealed with its room key: "<marker>group <id> <at> <from> start" as one is begun, and "end" from the last to leave -
// "id" eight hex digits, "at" the Unix seconds it was sealed, "from" who sealed it. Nobody is rung (2026-11-30: ringing everyone in a
// large room is noise) - the room's header and its row in the rail say a call is going, and anyone with the room key may join it.

const c_group_call_prefix = "☎group ";
const c_group_call_pattern = new RegExp( "^☎group ([0-9a-f]{8}) ([0-9]{10}) ([-a-z0-9]{3,12}) (start|end)$" );

// NOTE: How long a call begun and never said to have ended counts as going - the last to leave may have closed the page instead.
const c_group_call_stale_seconds = 4 * 60 * 60;

function group_call_message( id, at, from, kind )
{
   return c_group_call_prefix + id + " " + at + " " + from + " " + kind;
}

// NOTE: One of a group call's messages, opened - { id, at, from, kind } - or null if it is not one.
function parse_group_call_message( text )
{
   var match = c_group_call_pattern.exec( String( text || "" ) );

   return ( match === null ) ? null : { id: match[ 1 ], at: parseInt( match[ 2 ], 10 ), from: match[ 3 ], kind: match[ 4 ] };
}

function is_group_call_message( text )
{
   return parse_group_call_message( text ) !== null;
}

// NOTE: The call going in a room, from "opened" - [ { sender, text, unique } ] opened with its room key, oldest first - as { id, from,
// at } (when the node posted its start, in Unix seconds), or null for none: the latest begun and not ended since, posted within
// "c_group_call_stale_seconds" of "now" (the node's time). One sealed by anyone but whom the node says sent it is not taken. An end
// ends whichever call is going - two begun at once are the one call, the LiveKit room being the room's, and the last to leave may
// have joined by either.
function group_call_going( opened, now )
{
   var going = null;

   ( opened || [ ] ).forEach( function( message )
   {
      var call = parse_group_call_message( message.text );

      if( ( call === null ) || ( call.from !== message.sender ) )
         return;

      if( call.kind === "start" )
         going = { id: call.id, from: call.from, at: call_message_seconds( message.unique, call.at ) };
      else
         going = null;
   } );

   return ( ( going !== null ) && ( ( now - going.at ) <= c_group_call_stale_seconds ) ) ? going : null;
}

// NOTE: Whether "me" may begin a call in a room - not where nobody may post (nor reactions only), and only its owner or admin where
// only the owner may (2026-11-30). Joining one going needs only the room key.
function may_start_group_call( posts, owner, me )
{
   if( ( posts === c_posts_none ) || ( posts === c_posts_react ) )
      return false;

   return ( posts !== c_posts_own ) || ( me === owner ) || ( me === "admin" );
}

// NOTE: Whether a group call found going is told (2026-12-19: a chime, a notification and an offer to join) - only one new since the
// room was last looked at, not one found on the first look (as at sign in); begun by someone else; and not while in a call already.
function group_call_announce( was, going, looked, me, busy )
{
   return looked && !busy && ( going !== null ) && ( going.from !== me ) && ( ( was === null ) || ( was.id !== going.id ) );
}

// NOTE: How a conversation's row in the rail shows a call (2026-12-19: a direct call showed nothing there) - "ringing" for a direct call
// there not yet answered, either way; "going" for one answered, or a group call going there; else "".
function rail_call_state( room, call, group_going )
{
   if( ( call !== null ) && ( call.room === room ) )
      return ( ( call.state === "connecting" ) || ( call.state === "in-call" ) ) ? "going" : "ringing";

   return group_going ? "going" : "";
}

// NOTE: A group call's message as its line in the room ("" for anything else).
function group_call_line_text( call, me )
{
   if( call === null )
      return "";

   if( call.kind === "end" )
      return "The call ended";

   return ( ( call.from === me ) ? "You" : call.from ) + " started a call";
}

// NOTE: Who is in the call, for its bar - "Just you so far", "2 in the call".
function group_call_count_text( count )
{
   return ( count <= 1 ) ? "Just you so far" : count + " in the call";
}

// NOTE: How a call's tiles are laid out for "count" people (2026-12-01: sized to fill) - one alone, two side by side, then 2 by 2,
// 3 by 3 and 4 across; as few rows as fit them.
function call_grid( count )
{
   var people = Math.max( 1, Math.floor( Number( count ) || 1 ) );
   var cols = ( people === 1 ) ? 1 : ( people <= 4 ) ? 2 : ( people <= 9 ) ? 3 : 4;

   return { cols: cols, rows: Math.ceil( people / cols ) };
}

// NOTE: Who a group call shows large in speaker view (2026-12-01) - the one pinned, else the one speaking, else the one shown before,
// else the first; "" with nobody else. Each by identity, "others" everyone but this one.
function call_focus( others, pinned, speaking, current )
{
   var list = others || [ ];

   var found = [ pinned, speaking, current ].filter( function( who ) { return !!who && ( list.indexOf( who ) >= 0 ); } );

   return ( found.length > 0 ) ? found[ 0 ] : ( list.length > 0 ? list[ 0 ] : "" );
}

// NOTE: The rows the rest take under the one large in speaker view - six to a row.
const c_call_strip_most = 6;

function call_strip_rows( count )
{
   return Math.ceil( Math.max( 0, Number( count ) || 0 ) / c_call_strip_most );
}

// NOTE: What the call's media key is made from the room key with (HKDF-SHA256's "info") - a key for this room's calls alone.
function group_call_key_info( room )
{
   return "ciyam call " + room;
}

// NOTE: Whether the node has group calls, from its "livekit_url" setting (anyone may read it) - true with LiveKit's address,
// false with none ("@none"), null for anything else (an error, a time-out: not known, so asked again). "ws" and "http" as well as
// "wss" and "https" - set as a setting it is one of the latter, but from the node's config file it isn't checked.
function group_calls_set_up( text )
{
   var answer = String( text == null ? "" : text ).trim( );

   if( answer === "@none" )
      return false;

   return /^(wss?|https?):\/\/[^\s\/]+(\/[^\s]*)?$/.test( answer ) ? true : null;
}

// NOTE: LiveKit's server as a person can check it - "host:port" from its address, the port it has or the one its scheme implies
// (443), "" for an address not understood.
function call_server_text( url )
{
   var found = String( url == null ? "" : url ).trim( ).match( /^(wss|https|ws|http):\/\/([^\s\/:]+|\[[0-9a-fA-F:.]+\])(?::([0-9]+))?(\/|$)/ );

   if( !found )
      return "";

   return found[ 2 ] + ":" + ( found[ 3 ] || ( ( ( found[ 1 ] === "wss" ) || ( found[ 1 ] === "https" ) ) ? "443" : "80" ) );
}

// NOTE: A group call that couldn't be joined, or was lost, said with LiveKit's server and port (2026-11-30: to tell a wrong address
// or certificate from a blocked port) - "join" when it wasn't reached; "media" when it was but the call's media didn't connect
// (LiveKit's "could not establish pc connection": its media ports, apart from the server's); "refused" when it refused the node's
// token (its key or secret); "lost" for one that was going; "other" for anything here in the browser, which names no server.
function group_call_failed_text( url, kind )
{
   var server = call_server_text( url );
   var at = ( server !== "" ) ? " " + server : "";

   if( kind === "other" )
      return "Couldn't start the call in this browser - reload the page and try again.";

   if( kind === "refused" )
      return "The call server" + at + " refused the node's token - LiveKit's key or secret on the node may be wrong.";

   if( kind === "lost" )
      return "The call was lost - the connection to the call server" + at + " dropped.";

   if( kind === "media" )
      return "Reached the call server" + at + ", but the call's sound and video couldn't connect - its media ports may be blocked.";

   return "Couldn't reach the call server" + at + " - check the connection and try again.";
}

// NOTE: Whether leaving the page would end a call (2026-12-07: "can we avoid hanging up if a user clicks away?") - a one-to-one call
// made or taken ("call_state" its state, "" for none), not one only ringing here; or a group call joined or being joined.
function call_holds_page( call_state, in_group_call )
{
   return !!in_group_call || ( ( call_state || "" ) !== "" && ( call_state !== "ringing" ) );
}

// NOTE: The columns of a call's floating window ("chat_call_float.js") for "count" tiles - small, so no more than three across.
function call_float_cols( count )
{
   return ( count <= 1 ) ? 1 : ( ( count <= 4 ) ? 2 : 3 );
}

// NOTE: A tile's video as this browser has it, a line of the call's Technical details (2026-12-08: phones showed every tile black, their
// own too) - whether a picture arrives, is drawn and is playing. "facts": { name, video (false for a camera off), width, height,
// frames, playing, track, stream, tile }, each left out where not known.
function group_call_video_line( facts )
{
   var given = facts || { };
   var name = String( given.name || "?" );

   if( !given.video )
      return name + ": camera off";

   var parts = [ ( given.width && given.height ) ? given.width + "×" + given.height : "no picture yet" ];

   if( typeof given.frames === "number" )
      parts.push( given.frames + " frames" );

   parts.push( given.playing ? "playing" : "paused" );

   if( given.track )
      parts.push( "track " + given.track );

   if( given.stream )
      parts.push( "stream " + given.stream );

   if( given.tile )
      parts.push( "tile " + given.tile );

   return name + ": " + parts.join( " · " );
}

// NOTE: Why someone's video in a group call may be black, said on their tile (2026-12-06: phones showed others' tiles black) - their
// key not decrypting it, or the call server pausing it for a slow connection; "" for neither.
function group_call_tile_note( paused, undecrypted )
{
   if( undecrypted )
      return "Can't decrypt their video";

   return paused ? "Video paused - slow connection" : "";
}

// NOTE: The bar's button for a browser that won't play the call until it is tapped (2026-12-06 - an iPhone in Low Power Mode won't
// even play a muted video by itself); "" when it plays both.
function group_call_play_text( can_video, can_audio )
{
   if( !can_video && !can_audio )
      return "Tap for video and sound";

   if( !can_video )
      return "Tap to show video";

   return can_audio ? "" : "Tap to hear the call";
}

// NOTE: Which "group_call_failed_text( )" a failure to connect is, from what LiveKit threw - "media" for its peer connection (ICE as a
// word, not within "device" or "service"), "refused" for its token, else "join".
function group_call_failure_kind( message )
{
   var said = String( message || "" );

   if( /pc connection|peer ?connection|\bice\b/i.test( said ) )
      return "media";

   return /unauthori[sz]ed|invalid (authorization|token)|\b401\b/i.test( said ) ? "refused" : "join";
}

// NOTE: What you're sharing, on the small picture of it you're shown (2026-12-03: "the person sharing the screen has no indication as to
// what they are sharing") - from the browser's "displaySurface" for what was picked; one that doesn't say, your screen.
function call_sharing_text( surface )
{
   if( surface === "monitor" )
      return "Sharing your whole screen";

   if( surface === "window" )
      return "Sharing a window";

   return ( surface === "browser" ) ? "Sharing a tab" : "Sharing your screen";
}

// NOTE: A call's microphones, speakers or cameras as its menu lists them (2026-12-16: a call's sound didn't go through, and there was
// no way to see which microphone it used) - from the browser's "enumerateDevices( )" ("kind" one of "audioinput", "audiooutput" and
// "videoinput"), each { id, label, is_default, chosen }. Chrome's own "default" and "communications" are not devices but other names
// for one: the default is the one "default" names ("Default - <label>"), else the first; "in_use" the id the call uses, where "default"
// or none is the default - listed itself where it names none of the others (Chrome's own made-up devices, for testing). A device with
// no label yet (before the browser was allowed it) is numbered. Speakers begin with "System default" (id ""), chosen until one of them
// is - so choosing the one it happens to be is still a choice (2026-12-28: the sound was elsewhere, and choosing that one did nothing).
const c_call_device_nouns = { audioinput: "Microphone", audiooutput: "Speaker", videoinput: "Camera" };

function call_device_rows( devices, kind, in_use )
{
   var noun = c_call_device_nouns[ kind ] || "Device";
   var all = ( devices || [ ] ).filter( function( device ) { return !!device && ( device.kind === kind ); } );
   var named = all.filter( function( device ) { return device.deviceId === "default"; } )[ 0 ] || null;

   var real = all.filter( function( device )
   {
      return ( device.deviceId !== "default" ) && ( device.deviceId !== "communications" ) && !!device.deviceId;
   } );

   var speakers = ( kind === "audiooutput" );

   if( ( real.length === 0 ) && ( named !== null ) && !speakers )
      real = [ named ];

   var default_label = ( named !== null ) ? String( named.label || "" ).replace( /^Default - /, "" ) : null;
   var default_id = "";

   real.forEach( function( device, i )
   {
      if( ( default_id === "" ) && ( ( device === named ) || ( ( default_label !== null ) ? ( device.label === default_label ) : ( i === 0 ) ) ) )
         default_id = device.deviceId;
   } );

   if( ( default_id === "" ) && ( named !== null ) && !speakers )
   {
      real.unshift( named );
      default_id = named.deviceId;
   }

   var by_default = !in_use || ( in_use === "default" );
   var using = ( by_default && !speakers ) ? default_id : in_use;

   var rows = real.map( function( device, i )
   {
      return { id: device.deviceId, label: String( device.label || "" ) || ( noun + " " + ( i + 1 ) ), is_default: device.deviceId === default_id,
       chosen: device.deviceId === using };
   } );

   if( speakers && ( all.length > 0 ) )
      rows.unshift( { id: "", label: "System default", is_default: false, chosen: by_default } );

   return rows;
}

// NOTE: The device kept, if it is still there - else "", the browser's own choice.
function call_device_there( devices, kind, id )
{
   var there = !!id && ( devices || [ ] ).some( function( device ) { return ( device.kind === kind ) && ( device.deviceId === id ); } );

   return there ? id : "";
}

// NOTE: A microphone's level as the bars lit under it, of ten - from its loudest sample ("peak", 0 to 1), -60 dB none and -10 dB all.
// It hears something at all above "c_call_level_heard": a microphone that works gives some noise even in a quiet room, where one that
// doesn't (the wrong one, or one switched off) gives nothing.
const c_call_level_bars = 10;
const c_call_level_heard = 0.00001;

function call_level_bars( peak )
{
   if( !( peak > 0 ) )
      return 0;

   return Math.max( 0, Math.min( c_call_level_bars, Math.round( ( 20 * Math.log10( peak ) + 60 ) / 5 ) ) );
}

function call_level_heard( peak )
{
   return peak > c_call_level_heard;
}

// NOTE: The devices chosen for calls in this browser, kept as JSON - only the three kinds, each an id; anything else none.
function call_devices_parse( text )
{
   var kept = { };
   var parsed = null;

   try
   {
      parsed = JSON.parse( text );
   }
   catch( e )
   {
   }

   if( parsed && ( typeof parsed === "object" ) )
      Object.keys( c_call_device_nouns ).forEach( function( kind )
      {
         if( ( typeof parsed[ kind ] === "string" ) && ( parsed[ kind ] !== "" ) )
            kept[ kind ] = parsed[ kind ];
      } );

   return kept;
}

// NOTE: The node's "call" answer in text - LiveKit's address, a token and the LiveKit room's name, a line each - as { url, token,
// room }; "none" for a node with no LiveKit ("[none]"); null for anything else (refused, an error). The address "wss://" or "https://"
// as the node's setting allows ("is_livekit_url" in "ciyam_web_session.cpp"), or "ws://" or "http://" from its config file - LiveKit
// turns "https" to "wss" itself.
function parse_call_token( text )
{
   var answer = String( text == null ? "" : text ).trim( );

   if( answer === "[none]" )
      return "none";

   var lines = answer.split( /\r?\n/ );

   if( ( lines.length !== 3 ) || !/^(wss?|https?):\/\/[^\s\/]+(\/[^\s]*)?$/.test( lines[ 0 ] )
    || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test( lines[ 1 ] ) || !/^[0-9a-f]{32}$/.test( lines[ 2 ] ) )
      return null;

   return { url: lines[ 0 ], token: lines[ 1 ], room: lines[ 2 ] };
}

// NOTE: Exported for Node.js; in the browser these are plain globals.
if( typeof module !== "undefined" )
{
   module.exports = {
      c_call_chunk_chars: c_call_chunk_chars,
      call_relay_servers: call_relay_servers,
      call_has_candidates: call_has_candidates,
      c_call_fresh_seconds: c_call_fresh_seconds,
      c_call_end_failed: c_call_end_failed,
      c_call_end_crossed: c_call_end_crossed,
      call_message_seconds: call_message_seconds,
      call_messages: call_messages,
      call_livekit_key: call_livekit_key,
      c_call_livekit_mark: c_call_livekit_mark,
      call_livekit_offer: call_livekit_offer,
      call_livekit_voice: call_livekit_voice,
      call_description_voice: call_description_voice,
      call_ring_text: call_ring_text,
      call_camera_again: call_camera_again,
      call_no_camera_text: call_no_camera_text,
      call_cross_answers: call_cross_answers,
      call_calling_text: call_calling_text,
      call_menu_texts: call_menu_texts,
      call_participant_is: call_participant_is,
      is_livekit_call_offer: is_livekit_call_offer,
      parse_call_message: parse_call_message,
      is_call_message: is_call_message,
      call_states: call_states,
      call_line_text: call_line_text,
      call_elapsed_text: call_elapsed_text,
      call_ends_repeated: call_ends_repeated,
      group_call_message: group_call_message,
      parse_group_call_message: parse_group_call_message,
      is_group_call_message: is_group_call_message,
      group_call_going: group_call_going,
      may_start_group_call: may_start_group_call,
      group_call_announce: group_call_announce,
      rail_call_state: rail_call_state,
      group_call_line_text: group_call_line_text,
      group_call_count_text: group_call_count_text,
      call_grid: call_grid,
      call_focus: call_focus,
      call_strip_rows: call_strip_rows,
      group_call_key_info: group_call_key_info,
      parse_call_token: parse_call_token,
      group_calls_set_up: group_calls_set_up,
      call_server_text: call_server_text,
      call_sharing_text: call_sharing_text,
      attachment_label: attachment_label,
      attachment_label_text: attachment_label_text,
      attachment_label_sealed: attachment_label_sealed,
      attachment_label_opening: attachment_label_opening,
      call_device_rows: call_device_rows,
      call_level_bars: call_level_bars,
      call_level_heard: call_level_heard,
      call_device_there: call_device_there,
      call_devices_parse: call_devices_parse,
      group_call_failed_text: group_call_failed_text,
      group_call_tile_note: group_call_tile_note,
      group_call_video_line: group_call_video_line,
      call_holds_page: call_holds_page,
      call_float_cols: call_float_cols,
      group_call_play_text: group_call_play_text,
      group_call_failure_kind: group_call_failure_kind,
      c_group_call_stale_seconds: c_group_call_stale_seconds,
      c_format_colours: c_format_colours,
      c_format_codes: c_format_codes,
      shorthand_to_ansi: shorthand_to_ansi,
      has_shorthand_codes: has_shorthand_codes,
      format_pieces: format_pieces,
      format_shorthand_pieces: format_shorthand_pieces,
      strip_format: strip_format,
      ansi_to_shorthand: ansi_to_shorthand,
      format_restyle: format_restyle,
      format_selection_style: format_selection_style,
      format_styled_from_ansi: format_styled_from_ansi,
      format_styled_from_shorthand: format_styled_from_shorthand,
      format_styled_text: format_styled_text,
      format_styled_trim: format_styled_trim,
      format_styled_to_ansi: format_styled_to_ansi,
      format_styled_to_shorthand: format_styled_to_shorthand,
      format_styled_edit: format_styled_edit,
      format_styled_restyle: format_styled_restyle,
      format_styled_shared: format_styled_shared,
      format_history: format_history,
      format_history_record: format_history_record,
      format_history_select: format_history_select,
      format_history_undo: format_history_undo,
      format_history_redo: format_history_redo,
      switcher_apps: switcher_apps,
      notify_offer: notify_offer,
      node_version_text: node_version_text,
      switcher_title: switcher_title,
      signed_out_message: signed_out_message,
      is_signed_out_here: is_signed_out_here,
      format_tab_session: format_tab_session,
      parse_tab_session: parse_tab_session,
      switch_wants_new_tab: switch_wants_new_tab,
      switcher_row: switcher_row,
      which_apps_message: which_apps_message,
      app_open_message: app_open_message,
      is_which_apps_here: is_which_apps_here,
      app_open_here: app_open_here,
      page_left_message: page_left_message,
      page_left_here: page_left_here,
      is_error_response: is_error_response,
      error_text: error_text,
      parse_members: parse_members,
      typing_members: typing_members,
      typing_text: typing_text,
      typing_signal: typing_signal,
      parse_system_event: parse_system_event,
      parse_message_line: parse_message_line,
      parse_fetch_response: parse_fetch_response,
      derive_room_list: derive_room_list,
      apply_presence: apply_presence,
      next_start_point: next_start_point,
      peek_start_point: peek_start_point,
      keyboard_fit: keyboard_fit,
      unique_to_time: unique_to_time,
      unique_to_date: unique_to_date,
      unique_to_full: unique_to_full,
      day_key: day_key,
      day_label: day_label,
      room_close_state: room_close_state,
      can_close_room: can_close_room,
      can_change_expiry: can_change_expiry,
      expiry_label: expiry_label,
      expiry_choices: expiry_choices,
      is_expired: is_expired,
      said_by: said_by,
      expired_missing: expired_missing,
      expired_unread: expired_unread,
      day_line: day_line,
      can_poll_again: can_poll_again,
      invitable_names: invitable_names,
      invitees_option: invitees_option,
      is_reopen_notice: is_reopen_notice,
      live_poll: live_poll,
      reaction_refused_text: reaction_refused_text,
      room_close_label: room_close_label,
      close_time_from_input: close_time_from_input,
      c_when_weekdays: c_when_weekdays,
      c_when_before: c_when_before,
      c_when_after: c_when_after,
      when_day_text: when_day_text,
      when_value: when_value,
      when_parts: when_parts,
      when_month_length: when_month_length,
      when_label: when_label,
      when_month_label: when_month_label,
      when_add_months: when_add_months,
      when_month_grid: when_month_grid,
      when_add_days: when_add_days,
      when_day_allowed: when_day_allowed,
      when_range_problem: when_range_problem,
      when_first_offered: when_first_offered,
      days_between: days_between,
      sender_colour_index: sender_colour_index,
      is_entrance_room: is_entrance_room,
      is_reserved_room: is_reserved_room,
      posting_status: posting_status,
      invited_to_room: invited_to_room,
      pending_invitations: pending_invitations,
      escape_message_text: escape_message_text,
      message_prefix: message_prefix,
      base45_encode: base45_encode,
      base45_decode: base45_decode,
      sealed_qr_text: sealed_qr_text,
      sealed_from_qr: sealed_from_qr,
      scanned_message: scanned_message,
      message_unreadable_label: message_unreadable_label,
      message_plain_text: message_plain_text,
      reply_of: reply_of,
      reply_words: reply_words,
      reply_text: reply_text,
      reply_line: reply_line,
      reply_people: reply_people,
      can_reply: can_reply,
      message_links: message_links,
      is_unencrypted_message: is_unencrypted_message,
      c_reaction_emojis: c_reaction_emojis,
      c_reaction_names: c_reaction_names,
      parse_reactions: parse_reactions,
      is_irc_lock_refusal: is_irc_lock_refusal,
      is_busy_refusal: is_busy_refusal,
      busy_refusal_next: busy_refusal_next,
      is_room_refused_busy: is_room_refused_busy,
      is_room_name_taken: is_room_name_taken,
      error_after_first_line: error_after_first_line,
      invite_groups: invite_groups,
      is_already_invited: is_already_invited,
      is_session_over: is_session_over,
      reconnect_wait_ms: reconnect_wait_ms,
      node_started_at: node_started_at,
      parse_last_account: parse_last_account,
      message_state: message_state,
      reaction_chips: reaction_chips,
      apply_reaction: apply_reaction,
      reaction_options: reaction_options,
      can_react: can_react,
      paired_sender: paired_sender,
      paired_for: paired_for,
      keeps_focus_after_send: keeps_focus_after_send,
      message_bytes: message_bytes,
      c_max_message_bytes: c_max_message_bytes,
      unescape_message_text: unescape_message_text,
      describe_event: describe_event,
      password_strength: password_strength,
      sign_in_progress: sign_in_progress,
      password_strength_by_guesses: password_strength_by_guesses,
      suggested_passphrase: suggested_passphrase,
      password_refusal: password_refusal,
      user_initial: user_initial,
      sign_in_error_text: sign_in_error_text,
      is_blocked_device_error: is_blocked_device_error,
      irc_unavailable: irc_unavailable,
      is_no_session_error: is_no_session_error,
      recovery_words: recovery_words,
      recovery_words_problem: recovery_words_problem,
      word_completions: word_completions,
      word_first_match: word_first_match,
      words_entry_state: words_entry_state,
      words_entry_complete: words_entry_complete,
      recovery_error_text: recovery_error_text,
      recovery_error_step: recovery_error_step,
      own_reset_credentials: own_reset_credentials,
      own_reset_rounds_asked: own_reset_rounds_asked,
      own_reset_error: own_reset_error,
      in_time_order: in_time_order,
      last_editable: last_editable,
      edit_unchanged: edit_unchanged,
      c_poll_letters: c_poll_letters,
      poll_problem: poll_problem,
      poll_text: poll_text,
      poll_sent: poll_sent,
      parse_poll: parse_poll,
      poll_results: poll_results,
      poll_field_problems: poll_field_problems,
      room_name_problem: room_name_problem,
      room_dialog_problems: room_dialog_problems,
      poll_close_choices: poll_close_choices,
      duration_text: duration_text,
      poll_close_said: poll_close_said,
      poll_status_text: poll_status_text,
      poll_outcome: poll_outcome,
      poll_start_notice: poll_start_notice,
      poll_bar_text: poll_bar_text,
      poll_room_name: poll_room_name,
      later_start_point: later_start_point,
      pin_options: pin_options,
      send_message_options: send_message_options,
      is_attachment_name: is_attachment_name,
      attachment_stored_name: attachment_stored_name,
      attachment_text: attachment_text,
      attachment_clean_name: attachment_clean_name,
      audio_type: audio_type,
      clock_text: clock_text,
      next_voice: next_voice,
      voice_type: voice_type,
      voice_seconds: voice_seconds,
      audio_step: audio_step,
      next_voice_rate: next_voice_rate,
      voice_file_name: voice_file_name,
      parse_voice_rate: parse_voice_rate,
      with_voice_played: with_voice_played,
      parse_voice_played: parse_voice_played,
      attachment_details: attachment_details,
      attachment_of: attachment_of,
      attachment_drawn: attachment_drawn,
      attachment_line: attachment_line,
      c_attachment_most_bytes: c_attachment_most_bytes,
      delete_options: delete_options,
      can_pin: can_pin,
      pin_error_text: pin_error_text,
      pinned_signature: pinned_signature,
      recovery_texts: recovery_texts,
      visible_rooms: visible_rooms,
      dm_room_name: dm_room_name,
      dm_create_text: dm_create_text,
      dm_create_problem: dm_create_problem,
      dm_allowed: dm_allowed,
      dm_create_options: dm_create_options,
      parse_dm_name: parse_dm_name,
      is_dm_name: is_dm_name,
      dm_title: dm_title,
      find_dm_room: find_dm_room,
      dm_waiting_for: dm_waiting_for,
      dm_invite_outcomes: dm_invite_outcomes,
      dm_after_declines: dm_after_declines,
      dm_trusted: dm_trusted,
      dm_key: dm_key,
      dm_other_person: dm_other_person,
      dm_encryption_note: dm_encryption_note,
      group_encryption_note: group_encryption_note,
      encryption_badge: encryption_badge,
      encryption_action: encryption_action,
      room_key_receipt_text: room_key_receipt_text,
      room_key_receipt: room_key_receipt,
      key_note_text: key_note_text,
      member_key_state_text: member_key_state_text,
      member_key_by_id: member_key_by_id,
      c_no_room_key_id: c_no_room_key_id,
      key_id_to_tell: key_id_to_tell,
      contact_exchange_text: contact_exchange_text,
      owner_codes_needed_text: owner_codes_needed_text,
      owner_keyless_text: owner_keyless_text,
      member_keyless_text: member_keyless_text,
      keyless_note_text: keyless_note_text,
      owner_key_delivery: owner_key_delivery,
      member_receipt_due: member_receipt_due,
      member_key_hint: member_key_hint,
      room_key_recipients: room_key_recipients,
      room_key_sent_text: room_key_sent_text,
      sealed_too_long: sealed_too_long,
      can_have_room_key: can_have_room_key,
      room_key_text: room_key_text,
      parse_room_key: parse_room_key,
      room_key_in_message: room_key_in_message,
      owner_room_key: owner_room_key,
      room_key_masked: room_key_masked,
      picker_matches: picker_matches,
      picker_enter_choice: picker_enter_choice,
      picker_count_text: picker_count_text,
      dm_existing: dm_existing,
      dm_outsiders: dm_outsiders,
      name_list: name_list,
      dm_request_text: dm_request_text,
      unread_elsewhere: unread_elsewhere,
      declined_rooms: declined_rooms,
      pending_announcements: pending_announcements,
      announcement_stack: announcement_stack,
      announcement_audience: announcement_audience,
      c_announcements_collapsed: c_announcements_collapsed,
      seen_by: seen_by,
      continues_run: continues_run,
      notice_run: notice_run,
      seen_chips: seen_chips,
      merge_new_messages: merge_new_messages,
      needs_full_read: needs_full_read,
      posts_request_value: posts_request_value,
      can_change_posting: can_change_posting,
      can_leave_room: can_leave_room,
      pair_private_copies: pair_private_copies,
      private_label: private_label,
      with_sender: with_sender,
      edit_for_value: edit_for_value,
      is_timeout_response: is_timeout_response,
      arrived_after_timeout: arrived_after_timeout,
      c_max_timeouts_in_row: c_max_timeouts_in_row,
      composer_mode: composer_mode,
      composer_faint: composer_faint,
      is_voice_key: is_voice_key,
      parse_dismissed: parse_dismissed,
      add_dismissed: add_dismissed,
      c_max_dismissed: c_max_dismissed,
      page_files: page_files,
      parse_file_times: parse_file_times,
      file_times_changed: file_times_changed,
      badge_text: badge_text,
      page_title: page_title,
      encode_channel_field: encode_channel_field,
      decode_channel_field: decode_channel_field,
      parse_access_list: parse_access_list,
      format_access_list: format_access_list,
      retain_mode_of: retain_mode_of,
      choose_tab_action: choose_tab_action,
      address_without_source: address_without_source,
      linked_tab_address: linked_tab_address,
      room_from_hash: room_from_hash,
      answer_note: answer_note,
      answer_take: answer_take,
      c_answer_key: c_answer_key,
      call_in_choice: call_in_choice,
      messages_since: messages_since,
      tray_seen_next: tray_seen_next,
      unread_options: unread_options,
      call_page_title: call_page_title,
      call_mark_note: call_mark_note,
      call_mark_read: call_mark_read,
      call_start_note: call_start_note,
      call_start_take: call_start_take,
      ring_choice: ring_choice,
      chime_choice: chime_choice,
      chime_due: chime_due,
      parse_ring_reply: parse_ring_reply,
      plan_retain_choice: plan_retain_choice,
      c_saved_name_prefix: c_saved_name_prefix,
      account_display_name: account_display_name,
      display_to_hex: display_to_hex,
      display_from_hex: display_from_hex,
      display_problem: display_problem,
      displays_parse: displays_parse,
      own_display_parse: own_display_parse,
      person_name: person_name,
      saved_account_label: saved_account_label,
      stale_saved_names: stale_saved_names,
      order_saved_accounts: order_saved_accounts,
      chosen_saved_index: chosen_saved_index,
      c_storage_dismissed_by_name: c_storage_dismissed_by_name,
      c_storage_emoji_recent_by_name: c_storage_emoji_recent_by_name,
      with_pinned_shut: with_pinned_shut,
      account_storage_key: account_storage_key,
      c_storage_notify_by_name: c_storage_notify_by_name,
      notify_room_title: notify_room_title,
      notify_people: notify_people,
      notes_untold: notes_untold,
      chat_mark_fresh: chat_mark_fresh,
      notifications_due: notifications_due,
      messages_notification: messages_notification,
      notify_status_text: notify_status_text,
      notify_offer_bar: notify_offer_bar,
      notify_menu_word: notify_menu_word,
      pin_keyed_leftovers: pin_keyed_leftovers,
      is_valid_room_name: is_valid_room_name,
      is_valid_username: is_valid_username
   };
}
