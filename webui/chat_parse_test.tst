
== member list and presence ====================================
ok   three members parsed
ok   offline member
ok   two sessions
ok   hyphenated name kept
ok   extra=TIME suffix tolerated
ok   empty line yields none
ok   extra=ENHANCED - a member's display name after a star
ok   display names to and from the node's hex
ok   what's wrong with a display name
ok   the node's display names, and a person as shown
ok   your own display name from your row of the users
ok   typing and a conversation's title by display name
ok   online first then alphabetical

== ordinary chat messages ======================================
ok   kind
ok   unique
ok   sender
ok   leading marker space removed
ok   not edited
ok   inner spacing preserved

== edited messages =============================================
ok   edited flag
ok   marker stripped from sender
ok   text

== system events ===============================================
ok   kind
ok   verb
ok   sender
ok   invite verb
ok   invite room
ok   invite token
ok   invite room name
ok   create verb
ok   create room
ok   create name
ok   rename verb
ok   rename from
ok   rename to
ok   issued verb
ok   issued kind
ok   issued has no room
ok   issued recipients
ok   issued invite kind
ok   issued invite room
ok   issued invite recipients
ok   several recipients

== entrance room listing =======================================
ok   kind
ok   owner
ok   room number
ok   unread
ok   total
ok   name
ok   name with spaces

== posting restrictions ========================================
ok   unrestricted
ok   owner only marker
ok   locked marker
ok   suffix stripped from total (own)
ok   suffix stripped from total (none)
ok   name still parsed past a suffix
ok   locked convenience flag
ok   not locked when owner only

== room close times ============================================
ok   close time read
ok   total before a close time
ok   name past a close time
ok   posts open with a close time
ok   owner only marker before a close time
ok   locked marker before a close time
ok   total before a marker and a close time
ok   no close time, none read

== room message expiry =========================================
ok   expiry read
ok   total before an expiry
ok   name past an expiry
ok   posts open with an expiry
ok   expiry after a marker and a close time
ok   reactions only marker before an expiry
ok   no expiry, none read
ok   a zero expiry is none
ok   expiry verb
ok   - said as how long
ok   - a day
ok   - cleared
ok   - not as expected keeps its detail
ok   expiry label, none
ok   expiry label, a week
ok   expiry choices
ok   - the room's own put in its place
ok   - one of them not repeated
ok   the owner may change expiry
ok   - admin too
ok   - not a member
ok   - nor in a direct message made in an ordinary room
ok   - in the node's direct message, its owner
ok   - and the other of the two
ok   - not admin, not one of them
ok   - nor that once closed
ok   - General can
ok   - nor once closed
ok   expired - older than the expiry
ok   - not at the very time
ok   - not when pinned
ok   - not without an expiry
ok   - not without a unique
ok   expired missing - fewer read than were unread
ok   - as many read
ok   - a pinned one not counted
ok   - nothing read
ok   - nothing unread
ok   - one said since the entrance counted stands in for none
ok   said by a time - the same second in
ok   expired unread - of the last unread, those that have expired
ok   - all of them unread
ok   - none expired
ok   - none unread
ok   - in any order
ok   day line - a day's
ok   - its expired
ok   - no day known
ok   no close time, no state
ok   hours before, open
ok   the last hour, closing
ok   at the time, closed
ok   after, closed
ok   label today
ok   label tomorrow
ok   label within the week
ok   label past the week gives the date
ok   - a year on too
ok   label closed
ok   label none
ok   input to seconds
ok   empty input
ok   a partial input
ok   posting before the close
ok   no posting once closed
ok   not for admin either
ok   not for the owner either
ok   the owner may close
ok   admin may close
ok   a member may not
ok   not General
ok   not the Admin room
ok   not a direct message
ok   not once closed
ok   with no close time yet
ok   another poll - by the owner or admin, once a poll's room has closed
ok   who may be invited or asked to vote - everyone known but its maker, never admin
ok   - invited with where to read from: a new room's whole, an open room's from the next message, none without one
ok   - the notice of it opened again: its close set to a time already passed, not one to come
ok   - the newest of a room's polls takes votes; none without one
ok   - a vote on one before it said plainly; any other refusal as the node said it

== choosing a day and time =====================================
ok   a value from its parts
ok   - and back
ok   - read as the close field's was
ok   not a real day or time - none
ok   a leap year's 29 February
ok   shown yyyy-mm-dd
ok   a month's heading
ok   months on and back, over a year's end
ok   a month as six weeks
ok   - from the Monday on or before the 1st (a Sunday)
ok   - to the end, the next month's days outside
ok   - a month starting on a Monday starts there
ok   weekdays from Monday
ok   a day on and back, over a month's and a year's end
ok   a day between the limits may be chosen
ok   - the first and last days too, though only part of each is
ok   - not one before or after
ok   - with no latest, any day from the first
ok   a time before the first allowed
ok   - after the last
ok   - between, or right on either
ok   first offered - the next whole hour
ok   - over midnight, the next day

== who may post ================================================
ok   entrance room never accepts posts
ok   reserved room refused for a standard user
ok   reserved room allowed for admin
ok   open room allows anyone
ok   owner-only refuses a member
ok   owner-only allows the owner
ok   owner-only allows admin
ok   locked refuses the owner too
ok   locked is flagged as locked
ok   a reason is always given when refused
ok   reactions only read from the listing - with a close after it
ok   - a member: no posting, reacting allowed
ok   - the owner: no reacting either
ok   - admin, not the owner, as a member
ok   - set, said
ok   reserved room recognised
ok   other room is not the reserved room

== no new messages =============================================
ok   kind
ok   unique retained

== whole responses =============================================
ok   members
ok   messages
ok   no rooms
ok   has new
ok   entrance rooms
ok   entrance has no messages
ok   quiet poll has members
ok   quiet poll has no messages
ok   quiet poll has_new false
ok   error detected
ok   error yields no members

== polling start point =========================================
ok   one past the highest unique
ok   padded to 13 digits
ok   empty when nothing seen
ok   looking again starts from the last seen
ok   - zero padded
ok   - and from the start with nothing seen
ok   a keyboard over the page - it goes in what is left
ok   - none, nor for the browser's own bars
ok   - nor zoomed into
ok   - never above the page, as it springs back

== room ordering ===============================================
ok   unread first, then by number

== room name validation ========================================
ok   accepts a plain name
ok   accepts parentheses
ok   accepts an apostrophe
ok   rejects underscores
ok   rejects too short
ok   rejects a leading digit
ok   rejects a trailing space
ok   rejects a double space
ok   rejects doubled ampersands
ok   rejects empty parentheses
ok   rejects reversed parentheses
ok   rejects two open parentheses
ok   the rule a name breaks, said
ok   the room dialog's problems by part - each mode

== username validation =========================================
ok   accepts a simple name
ok   accepts an inner hyphen
ok   rejects capitals
ok   rejects too short
ok   rejects too long
ok   rejects a trailing hyphen
ok   rejects a doubled hyphen
ok   rejects a leading digit

== sender colours ==============================================
ok   stable for a given name
ok   within range
alice: 2
jun-w: 6
mira: 3
admin: 4

== helpers =====================================================
ok   entrance room recognised
ok   other room not entrance
ok   time shape
ok   time of a bad unique

== system events ===============================================
ok   allows verb
ok   allows keeps its detail
ok   assign verb
ok   assign names the old owner
ok   assign names the new owner
ok   closes verb
ok   - said with the day and time
ok   - the earlier form said the same
ok   - a real owner change is not one
ok   - a close not as expected keeps its detail
ok   a bare verb has no detail
ok   a bare verb still parses

== invitations already sent ====================================
ok   single recipient found
ok   every name in a list found
ok   another room ignored
ok   a private message receipt ignored
ok   nothing for an unknown room
ok   no messages is no invitations

== pending invitations =========================================
ok   ignore names its room
ok   reject names its room
ok   an answered invitation is not pending
ok   one per room, joined rooms left out
ok   newest first, latest details win
ok   inviter is the sender
ok   a name with brackets kept
ok   joining clears it
ok   no messages, none pending
ok   never the reserved room, never without a token
ok   the rooms this user declined
ok   someone else's decline is not this user's
ok   a declined invitation is not pending, with no :ignore
ok   another's decline leaves this user's invitation
ok   without 'me', declines are not counted

== line breaks and backslashes =================================
ok   six messages, one line each
ok   a line break comes back as one
ok   a stored backslash comes back single
ok   backslash then break
ok   an ending backslash is only that
ok   a tab comes back as one
ok   the prefixes - ordinary, private, a system event, a prompt read as ordinary
ok   - encrypted, public and private, as the chat seals them
ok   - an invitation, "invite <room>" now (no "room")
ok   a carriage return too - in an encrypted message, its " X" read back to "X\r" (the server's prefixes, 2026-11-05)
ok   anything else after a backslash kept as it came
ok   sending doubles a backslash
ok   sending leaves breaks alone
ok   sending keeps a ';' - the server splits on it otherwise
ok   after sending, a computer keeps the focus in the message box
ok   a phone lets it go, so its keyboard goes away
ok   a round trip keeps what was typed
ok   sending turns a CR, or a CR and line feed, into a line feed
ok   - so nothing typed can start 'X\r'
ok   a message's kind from its start - a letter and a CR
ok   Base45 - RFC 9285's examples
ok   - and back
ok   - not Base45: a value too big (RFC's 'GGW'), a lone character, one outside its 45
ok   an encrypted message as a QR code's text - 'X:', then its bytes in Base45, only QR's alphanumeric characters
ok   - read back exactly as kept
ok   - nothing for what is not one
ok   a code scanned in to post - the message as kept, or why not
ok   an encrypted message said so, not shown as its ciphertext
ok   - and in the plain places, the pinned line and Home
ok   a reply - its stamp and its words
ok   - anything else isn't one
ok   - as sent, read back the same
ok   - words typed that would read as one, not a reply, are kept
ok   - one with a room key is still seen to have it
ok   - its stamp not in the plain places, the pinned line and Home
ok   - nor a room key whole
ok   - what it shows of the other, on one line
ok   - a call only as one
ok   - a private one answered to the same people
ok   - not a deleted one, a system line, a key's note, or one of a kind not known
ok   a message not encrypted is marked, as 'irc.cin' marks one
ok   - only where it could have been encrypted - a room with no key says so once instead

== links in messages ===========================================
ok   an address in words becomes a link, the words either side kept
ok   - a message with none is one piece of words, and nothing is none
ok   - http too, two in one message, and one at each end
ok   - the full stop, comma or quote after one left out
ok   - a closing bracket only with its opening one, as Wikipedia's are
ok   - the query and the part after a '#' are its own
ok   not 'javascript:', 'data:', 'ftp:' nor a bare 'www.' - those stay words
ok   - nor one inside a longer word, nor one with no host
ok   - nor one with a name before its host, that reads as somewhere it is not
ok   a look-alike international host shown as it is opened, in its 'xn--' form
ok   - as is one with a hidden right to left mark, or a host encoded in '%'
ok   - a host in capitals or a path in another script shown as typed
ok   an address stops at a space, a line break or a '<'

== message size ================================================
ok   letters are a byte each
ok   an accented letter is two
ok   an emoji is four
ok   a line break is one
ok   the limit is 2200 bytes
ok   under what the server takes from the longest name

== room events in plain words ==================================
ok   joined
ok   left
ok   created
ok   invited you
ok   renamed
ok   handed over
ok   posting set
ok   posting locked
ok   invitation sent
ok   private message sent
ok   answered
ok   declined
ok   an unknown verb keeps its words, without the colon

== rooms shown in the rail =====================================
ok   admin sees Administration
ok   others do not
ok   the list itself is untouched

== time-outs ===================================================
ok   a time-out is recognised
ok   another error is not one
ok   an answer is not one
ok   nothing is not one
ok   three in a row ends the session
ok   sent after all - newer than the start point
ok   the same words from before the send do not count
ok   someone else's words do not count
ok   not there - not sent
ok   an edit arrived if its message now reads so
ok   an edit that did not take
ok   no start point yet - anything of mine counts

== read markers ================================================
ok   the read point is kept
ok   the session count is still right
ok   a line without it has none
ok   room key ids - after the read point, or alone, in lower case
ok   each marker under the last message before the read point
ok   the user's own is left out
ok   a read point equal to a message's unique has read that message
ok   a read point before every message shows nothing
ok   a run of one person's messages - in order, within five minutes
ok   a run of notices as one line
ok   - the names shown, and how many others
ok   seen by, as initials - the first three, then how many more
ok   names under one message are sorted

== reading only what is new ====================================
ok   new ones are added after
ok   one already held is not taken twice
ok   same unique, different entry - both kept
ok   nothing held yet
ok   nothing new
ok   an announcement takes the cheap read
ok   nothing came back - read it whole
ok   an invitation - read it whole
ok   an answered one - read it whole
ok   a decline - read it whole
ok   a join - read it whole

== changing who may post =======================================
ok   the server's value is in capitals
ok   anything else is nothing
ok   the owner may change it
ok   admin may
ok   another member may not
ok   a member may leave a room
ok   - General too, now
ok   - not one they own
ok   - never the Admin room, nor the entrance
ok   - not one the listing does not have yet
ok   nobody for Administration
ok   nobody for the entrance
ok   nothing known, nothing changed

== emoji =======================================================
ok   eight categories, none empty
ok   each entry has a name
ok   no emoji is listed twice
ok   none is longer than 16 bytes
ok   at least 500 in all
ok   code points become the character
ok   with a variation selector
ok   a keycap
ok   search by the start of a word
ok   every word must match
ok   extra words count
ok   a name match comes before a keyword match
ok   hyphenated names split
ok   nothing typed, nothing found
ok   no match
ok   autocomplete: a colon and two letters
ok   autocomplete: at the very start
ok   autocomplete: only up to the cursor
ok   autocomplete: one letter is not enough
ok   autocomplete: not a time
ok   autocomplete: not a link
ok   autocomplete: not a smiley
ok   autocomplete: not once a space is typed
ok   autocomplete: not glued to a word
ok   autocomplete: after a line break
ok   shortcode from a name
ok   shortcode without the punctuation
ok   shortcode keeps + and -
ok   suggestions: _ for a space
ok   suggestions: at most eight
ok   suggestions: as many as asked
ok   recent: newest first
ok   recent: once each
ok   recent: capped
ok   recent: read back
ok   recent: damaged is empty
ok   recent: stray entries dropped

== private messages ============================================
ok   a public message is not private
ok   a private one is, without its marker
ok   the sender's copy and its receipt become one
ok   the copy carries who it went to, less the sender
ok   a receipt with no copy stays a notice
ok   an edited public message is public
ok   the message box's faint words
ok   the key that records
ok   - not without Alt, nor held down
ok   the message box, to everyone
ok   the message box, to named people
ok   the message box, editing a public message
ok   the message box, editing a private one
ok   an edit decides, whoever is picked
ok   a public message is edited as for=<unique>
ok   a private one as for=!<unique>
ok   an edited private message stays private
ok   an edited one in the old form is unchanged
ok   a message starting ! in the old format is not private
ok   and keeps its !
ok   label on a received one
ok   label on a sent copy
ok   the sender is added to for
ok   only once
ok   not when unknown

== announcements ===============================================
ok   admin's messages, newest first
ok   a multi-line one keeps its lines
ok   an edited one is still admin's
ok   dismissed ones are left out
ok   nothing read, nothing shown
ok   admin's note to one person (a room key's) is not an announcement
ok   a stack of five shows the newest two
ok   expanded, all of them
ok   two or fewer are never held back
ok   three is collapsed
ok   preview audience: everyone
ok   preview audience: named people
ok   preview audience: admin's own copy left out
ok   dismissed list read back
ok   a damaged value is nothing dismissed
ok   nothing stored is nothing dismissed
ok   stray entries are dropped
ok   dismissing adds the id once
ok   and keeps the newest
ok   the list stays capped

== unread while the rail is out of sight =======================
ok   the open room is not counted
ok   each invitation counts one
ok   Administration counts for admin only
ok   nothing open counts every room
ok   no rooms, no count
ok   badge for none
ok   badge for some
ok   badge capped
ok   a page's title - with what waits
ok   a page's title - nothing waiting, the title alone
ok   a page's title - capped as the badge is

== signing in - what it is doing ===============================
ok   securing the password - how far, for the bar
ok   - with the sign in's Remember choice: the password kept, the PIN only, nothing
ok   - waiting to try the other way, counted down; updating; and otherwise contacting

== password strength ===========================================
ok   empty says nothing
ok   under seven is unsatisfactory
ok   seven digits is weak
ok   twelve lower case is moderate
ok   digits and lower, eight long, is moderate
ok   three kinds with digits, ten long, is strong
ok   all four kinds, twelve long, is very strong
ok   boundary: 7 x 7 = 49 is strong
ok   by guesses - the predictable refused, however many kinds of character
ok   - and the rest by how many
ok   - the account's own PIN or name in it counts for little
ok   - under seven still unsatisfactory, before it is asked
ok   - why one cannot be saved: too short, or too easy to guess
ok   - not read in: the rules as before
ok   a suggested passphrase - five words, eleven bits each

== user initial ================================================
ok   first letter, upper case
ok   admin
ok   a PIN
ok   nothing

== direct messages =============================================
ok   named from the sorted people
ok   the same whoever starts it
ok   a group
ok   names cleaned and not repeated
ok   a valid room name
ok   three short names still fit
ok   too many names to fit: no conversation name
ok   read back: the people
ok   read back: the first form still
ok   a hashed name is not a conversation
ok   one conversation whichever form it is named in
ok   an ordinary room has no key
ok   not a direct message: an ordinary room
ok   not a direct message: one person
ok   not a direct message: a room called Private with other words
ok   not a direct message: not usernames
ok   shown as the other person
ok   shown as the others
ok   an ordinary room keeps its name
ok   finds the conversation - the lowest numbered of two
ok   not one owned by someone it does not name
ok   none yet
ok   found by its people, in the new form too
ok   too big a group finds nothing - not an ordinary room either
ok   a conversation open
ok   one started here, not joined yet
ok   their request
ok   not a request from someone it does not name
ok   nothing yet
ok   a group is its own conversation
ok   waiting for whoever has not joined
ok   nobody left to wait for
ok   a member has joined, though their :joined is gone from the queue
ok   whom each conversation was for, and who declined
ok   a group's, each name once - a decline only from someone invited
ok   nothing for someone who started none
ok   someone who joined, then left, is not waited for
ok   a decline: still waiting for the rest, held kept
ok   the last to answer declines, the other joined: held sent
ok   everyone declined: held dropped
ok   nobody declined: nothing changes
ok   trusted when the owner is named
ok   not when someone else owns it
ok   an owner not known yet is trusted until it is
ok   an ordinary room is never a direct message
ok   a member the name leaves out
ok   nobody left out
ok   names listed
ok   a request from one person
ok   a request for a group
ok   a request, by display names

== direct messages on the server ===============================
ok   the server's name read
ok   one person twice is not a conversation
ok   nor three, nor a name that is not a username
ok   shown as the other person
ok   trusted as it is - the server built it
ok   the same conversation as the prototype's, by its people
ok   the other person in a direct message, to encrypt to
ok   - what the line under it says
ok   - a group's, with a room key or without
ok   what would encrypt it - your keys set up
ok   - their contact code added
ok   - a group's, your keys set up
ok   - nothing to offer: encrypted, a room key to make, keys unread, or not yet known
ok   the encryption badge - none while the keys are read, or where it cannot be encrypted
ok   - encrypted, and who can read it
ok   - not encrypted, and what would encrypt it
ok   - a room with no key: for its owner, for anyone else, and a group's direct message - only its owner can make one
ok   - a member: where the owner's key comes from, and what it needs (2026-11-02)
ok   the owner's room key in their direct message - the newest for the room, from them
ok   - none from the owner, or none for the room
ok   - not one this person removed
ok   - nor one removed, known by its mark (the chat keeps only marks)
ok   a room key's receipt - written and read back
ok   - as the member sees it
ok   - not a receipt: words around it, or a key
ok   the owner's key received - its receipt there, the message carrying that key to delete, not one with another key or room
ok   - a receipt for another key: this one sent, waiting to be added
ok   - a new key since: to send
ok   - a receipt only from the member, not from the owner
ok   a member with the key passed it again - a receipt due
ok   - not once their receipt for it is there, nor for a note with another key, nor from anyone but the owner
ok   a member's state with the room key, for the owner
ok   a member's room key id - the room's now, another, none, or not known
ok   - this browser's told only when the member line does not show it; having none, said only over one it had
ok   exchanging contact codes with someone - neither, theirs here, theirs just added
ok   - the owner told as someone joins without it
ok   - several, found together at a sign in, said in one
ok   the owner's plain note to a member without their contact code
ok   over a member's message box without the key - accept it, or exchange codes first
ok   under the owner's room in the rail - members without the key, as last found
ok   a key note in words - never the key - to its sender and to its member
ok   - its receipt, both ways; any other message not one
ok   - received, its key message already deleted: nothing left to delete
ok   - a room key sent to each other person once
ok   - and what came of it
ok   - a message too long to encrypt: over 1,000 bytes
ok   a room key - for a room, not the entrance or reserved ones, nor a direct message
ok   - shown as the console shows it
ok   - given as the console shows it, or alone, spaces and case aside
ok   - another room's, or not 32 hex digits, refused and said
ok   - a message that starts with one, as shared in a direct message - words after it too (2026-10-26)
ok   - 64 hex digits taken too
ok   - the whole message pasted, words after the key
ok   - shown cut short in a message: its room, the first and last four digits, the words after it
ok   picker: a search shows names holding it, in any case, and nothing typed shows everyone
ok   - Enter with one person shown chooses them; with none, two, or one who cannot be chosen, no one
ok   - the count above the list
ok   found in the rail
ok   their request found
ok   a request to message you
ok   two people start one as .<the other>
ok   whoever starts it
ok   a group keeps the prototype's room
ok   too big a group, nothing
ok   never signed in
ok   already have one
ok   a group's name taken by another room
ok   anything else as it came
ok   two people may
ok   not with admin
ok   nor admin with anyone
ok   nor with yourself
ok   anyone else may message someone
ok   the server's room names the other person, to make and invite at once
ok   a group's room takes its people in the one request
ok   the server's words for admin, as they come

== sign in errors ==============================================
ok   a missing connect status, in plain words
ok   a session the node could not start, said so - not called a lock (ISS-056)
ok   a session not started, known
ok   any other error as it is, less its 'Error:'
ok   a blocked browser, said so (ISS-053) - not taken as a node set up again
ok   nothing
ok   a wrong password on a locked node - the node's own words, as on any other (ISS-056)
ok   recovering onto a node not set up, refused - someone else setting it up, not the words
ok   recovering a locked node - the sign in's words, back to the sign in
ok   recovering onto a node not set up - its own words, the caution, back to setting up
ok   the chat not turned on

== session handover fields =====================================
ok   hyphen is encoded
ok   colon is encoded
ok   equals is encoded
ok   comma is encoded
ok   plain name unchanged
ok   round trip
ok   empty encodes empty
ok   malformed decodes empty

== saved account list ==========================================
ok   no key yet
ok   empty string is no accounts
ok   a single account
ok   leading blank dropped
ok   trailing blank dropped
ok   interior blank dropped
ok   surrounding space trimmed
ok   duplicates collapsed
ok   emptied list removes the key
ok   list of blanks removes the key
ok   one account formats
ok   accounts are sorted
ok   round trip repairs corruption

== a tab for each page =========================================
ok   no tab of that name - the browser made an empty one: load it
ok   a tab on this session: switch to it, no reload
ok   a tab signed in as someone else: leave it, open another
ok   a tab signed out: leave it, open another
ok   neither signed in: still another - nothing to share

== an address once a link has ended ============================
ok   source goes, the section stays
ok   other parameters stay
ok   an address with no source is left as it is

== a linked tab opens on the same room =========================
ok   the room goes in the address
ok   a room already asked for is replaced
ok   no room open, no room asked for
ok   the room asked for
ok   a call answered from another page - its room and who
ok   an answer for the call's own tab says so, any other not
ok   where a call opens - in the page unless chosen otherwise
ok   the call's own tab titled by who it is with, or its room
ok   a whole read made one that leaves the room unread, any other left
ok   messages since one seen - others' alone, not those not shown
ok   - and only those after this person's own last
ok   a room opened - nothing counted until it is read, then all there is is seen
ok   - seen to its end while in front, and no further out of sight, nor when read afresh
ok   - chosen again, its list emptied until it is read: what was seen kept
ok   a call to be made in its own tab - taken as noted, not too late nor from anything else
ok   a call going on in another tab - this person's, and marked lately
ok   the call ringing for this person, as the node says it
ok   the ring chosen - none, one there no longer or anything unknown the marimba
ok   the message sound chosen - none kept or anything unknown the chime
ok   a message sound due - the first, or four seconds after the last
ok   - and after the clock is put back
ok   only a room number

== remember on this device =====================================
ok   an account not saved shows Nothing
ok   saved, no password: The PIN only
ok   saved with a password: both
ok   no account yet
ok   Nothing forgets the account and its password
ok   Nothing for the last account removes the key
ok   The PIN only: saved, any password dropped
ok   The PIN and the password
ok   both, but no hash held - the PIN only

== day labels ==================================================
ok   same day is Today
ok   one day back is Yesterday
ok   two days back is a weekday
ok   six days back is still a weekday
ok   seven days back gives a date - yyyy-mm-dd, after its weekday
ok   - a year back too
ok   seven days back drops the bare weekday
ok   a bad unique has no label
ok   day key shape
ok   day key of a bad unique
ok   same day shares a key
ok   different days differ
ok   days between counts calendar days
ok   full stamp - weekday, yyyy-mm-dd, the time to the second
ok   full stamp of a bad unique

== the app switcher ============================================
ok   admin's apps, the chat marked
ok   a member's - no console
ok   admin on a phone - no console
ok   the accounts page is My account for everyone - People is in Home (2026-10-11)
ok   each app's page and tab
ok   the button's name
ok   an app not known - no name
ok   signed out - the message
ok   signed out - this session
ok   signed out - another account's session
ok   signed out - the account's on another device
ok   signed out - the same account, on a newer session
ok   signed out - the same account, being signed in again
ok   signed out - this tab signed in to nothing
ok   signed out - no account told and none here
ok   signed out - a channel string is not one
ok   a row - opens here, a new tab at its right
ok   a row - open in another tab, gone to
ok   a row - this app, open elsewhere too
ok   a plain click - this tab
ok   ctrl, cmd or shift and click - a new tab
ok   the middle button - a new tab
ok   no event - this tab
ok   which apps - the question
ok   which apps - this session
ok   which apps - another session
ok   which apps - signed in to nothing
ok   an app open - this session, and its page
ok   an app open - another session
ok   an app open - not a key
ok   an app open - no page
ok   an app open - a signed out message is not one
ok   a page left - the message
ok   a page left - this session
ok   a page left - another session
ok   a page left - not an id

== the session kept for the tab ================================
ok   never the hashed password
ok   read back as it was
ok   admin kept as admin
ok   nothing kept
ok   not JSON
ok   not a PIN
ok   no session
ok   no device
ok   admin only when it says so exactly

== recovering with the twelve words ============================
ok   typed with spaces
ok   pasted with numbers, commas and line breaks, any case
ok   nothing
ok   twelve known words - nothing wrong
ok   none yet
ok   a misspelling said before a count
ok   too few
ok   too many
ok   completions start with what is typed - not anywhere in a word
ok   any case, spaces trimmed
ok   at most the limit
ok   a whole word that is the only one - none
ok   nothing typed, or not a word - none
ok   no word starts so - none

== typing the twelve words =====================================
ok   the first word that starts so
ok   a whole word before a longer one
ok   any case
ok   none starts so, nothing typed, not letters
ok   drawn exactly as typed - the words, the spaces, the one being typed
ok   - and the rest of the word offered
ok   a part no word starts with - marked, nothing offered
ok   after a space, nothing being typed - nothing offered
ok   a whole word typed - nothing more offered
ok   no list yet - nothing marked
ok   nothing typed
ok   a space after part of a word takes the word
ok   the first word too
ok   a whole word is left as typed
ok   none starts so - left as typed
ok   no space at the end - left alone
ok   a line break is a space - and takes the word
ok   an account's name on screen - its username
ok   - admin, with none of its own
ok   - never a PIN
ok   a saved account listed by its name
ok   - one saved before names were kept, by its place
ok   saved accounts - by name, A to Z whatever the case, then those with no name as saved
ok   - none saved
ok   the account just signed out of - chosen
ok   - not saved, or none yet - the first
ok   names whose PIN is no longer saved - let go
ok   - none saved, every name goes
ok   dismissed announcements kept by name
ok   recent emoji kept by name - admin's as admin
ok   the keys kept by PIN before - let go, nothing else
ok   the node's refusals - not its words
ok   - what it answered for words not its own, before commit 'a9d18319'
ok   - not locked
ok   - anything else as it came
ok   a refusal's step - the words for words not taken, the password's for the rest, and never the words onto a new node
ok   a reset with words - its own words, the PIN asked, a new password for this account alone
ok   - its credentials: the name, the password's hash, then the guard's rounds and check
ok   - without a name when this browser has none
ok   - none for a guard that isn't one, a name with a colon or a hash that isn't hex
ok   - the rounds the node said its guard has, else 0
ok   - its refusals, and the step each is said on

== pinned messages =============================================
ok   a pinned message - pinned, the sender without its "!"
ok   - pinned and edited - "!admin*"
ok   - an ordinary message carries no pinned mark
ok   a read with one pinned - the room's pinned set
ok   - the messages back in time order, the pinned among them
ok   - new because of the others
ok   a poll with nothing new but the pinned - not new
ok   - and the start point not taken back to it
ok   - a read whose newest is pinned moves it on
ok   - none yet, or nothing read - as it comes
ok   nothing pinned - none, as before
ok   in time order - by unique, a shared one as it came
ok   the Admin room read whole when only its pinned came back - nothing new among them
ok   the strip shut for a room, then open again - the others kept
ok   Up edits the newest of your own - others' and nothing to edit passed over
ok   an edit saved as it was - unchanged, space at the ends aside
ok   a message edited to spaces - deleted, public or private (2026-10-15)
ok   - an ordinary one carries no deleted mark
ok   deleting - an edit to two spaces, private with its "!"
ok   - not pinned, nor announced
ok   pinning - an edit to nothing but the prefix
ok   a file attached - its option before the words, an edit's too
ok   - its label after it (2026-12-16), not an edit's
ok   a file's label - its name (or that sealed) in hex, read back; nothing, too long or not hex none
ok   - read back
ok   - a name sealed as bytes, short enough to keep, and its bytes again; anything else none
ok   a stored name - the hash and its own extension, none when sealed or odd
ok   - told from anything else
ok   what goes with it - size, the name on one line, the words
ok   - and the name alone, as a label gives it
ok   - read back, words with CRs of their own kept, and as opened (line breaks)
ok   - a name without what can't be seen in it, and with nothing else, one of its own
ok   - drawn as a picture, but never an SVG
ok   a message's attachment - plain, sealed, or none
ok   - its own kind of message (2026-12-16) read back as before, plain or sealed; the old form as it was
ok   - shown on one line, and not as a kind the chat can't show
ok   a voice message - named by when it was recorded, its length and kind
ok   - its length read back, from the first ones' names too
ok   - any other file isn't one
ok   - on one line, with its length
ok   - recorded as AAC where the browser can, else what it can
ok   a file played in the chat - by its extension, a webm only as a voice message
ok   a length as a clock
ok   an arrow key moves five seconds, or one in a short one, and not past either end
ok   the speed - round from one to the next, and as kept
ok   the voice message played next - below it, someone else's, not yet played
ok   those played, kept in mind - the last ones only
ok   a message written - alerted for, private "for" its people; an edit not alerted (2026-12-09)
ok   who may pin - the room's owner, any ordinary message (2026-10-30)
ok   - in a direct message, either person their own only - its owner too (2026-12-16)
ok   - a member refused, said plainly
ok   the ninth pin refused - said plainly
ok   - a private one
ok   - another's in a direct message
ok   - anything else as it came
ok   - redrawn when what it shows changes
ok   - its reactions too

== formatting ==================================================
ok   the console's codes as it sends them - bold red is bold, then red
ok   - a '%..%' not one of them left as typed
ok   - every code of the console's
ok   the preview only when there is a code
ok   a stored message drawn - a run each style
ok   - the ends of one style each, as other clients send them
ok   - the lighter colours and the bright backgrounds
ok   - 256 colours and true colour passed over, numbers and all
ok   every other escape dropped - cursor, clearing, a title, a link, a bell
ok   - an escape cut short, and the control characters
ok   - line breaks and tabs kept
ok   - DCS, SOS, PM and APC dropped to their end
ok   - one never ended drops only its opening, not the rest
ok   - a two-character escape and one with intermediates
ok   - text turned to run the other way - its characters dropped
ok   a long SGR still read
ok   - details after ':' kept with their number - no italics from a colour
ok   - one with a private marker is not a style
ok   a message with no codes - one plain run
ok   to edit - escapes back to the console's shorthand, plain left alone
ok   bold a word
ok   - then red - its bold-red code
ok   - red again takes it off, then bold again
ok   bold inside red - the red put back after it
ok   bold off the middle of bold
ok   a selection across a code - by the words, not the codes
ok   clear formatting on part
ok   over several lines
ok   text that would join a code into one of the console's codes - nothing done rather than the message changed
ok   nothing selected, or only codes - nothing done
ok   the buttons pressed - what every selected character has
ok   the console's own codes typed by hand - drawn the same as the bar's
ok   styled - the words alone in the box
ok   - from a stored message, the same
ok   - back to the console's shorthand, for Codes
ok   - as sent: escapes, the same as the console's shorthand gives
ok   - a '%R%' typed as words stays words when sent
ok   - with Codes on it becomes its code, as it always has
ok   - bold then red together - its bold-red code, and off at the end
ok   typing at the end of a red word - red too
ok   typing before it - plain, as the word before
ok   deleting part of a styled word - the rest keeps its style
ok   a word pasted over a selection - the style before it
ok   everything deleted, then typed - plain
ok   an emoji - two of the box's places - in one go
ok   the first of two like characters deleted - the one left keeps its own style
ok   a space typed after a word with a background - the word's style, as typed after it
ok   an emoji typed before a like one - each keeps one style for both its halves
ok   a caret that does not fit what changed - as without one
ok   the bar on the words - bold, and bold again takes it off
ok   - the same colour again takes it off, clear takes everything
ok   - nothing selected, nothing done; the words left alone
ok   - the one it was given is not changed
ok   the buttons pressed - what every selected character has
ok   undo - typing joined into bursts, a new one at the first space after a word
ok   - a pause of a second starts another
ok   - a format change is a state of its own
ok   - undo takes the bold off, the words left, selected as they were
ok   - again takes back the last word typed
ok   - redo puts both back
ok   - nothing further either way
ok   - a red word deleted comes back red
ok   - something new after an undo drops what could have been redone
ok   - a change that changes nothing only moves the selection
ok   trimmed as the words are - styles kept
ok   the chat open here - its mark just left, or a minute old
ok   - gone, never there, or not a time
ok   told of by one page - all of them the first time
ok   - not again by the other, a minute behind
ok   - but another message in the room
ok   - the same total long after is news, and the old forgotten
ok   whose names notifications could say - in direct messages and inviting, each once, not one's own
ok   - no rooms
ok   notifications - nothing on the first look, only what it saw
ok   - a room's unread up, by its name; a conversation by its person; the open room left to its messages
ok   - an invitation to a room, and a request for a conversation
ok   - nothing again for what was seen, or a count that went down
ok   - the open room, the tab hidden (nothing read): by how far its total went up, as its unread need not move
ok   - invitations not yet read, then read: those waiting are not news
ok   - one that comes after, is
ok   the open room's new messages - who, never what
ok   - not for one's own, a system line, or a deleted one
ok   - nor a pinned message, brought by every read, nor one not after the read's start
ok   - a new one after the read's start, still
ok   the switch's line, as the browser allows
ok   - and its word in the account menu
ok   - offered once: not asked yet, and the browser can
ok   kept per account, by name
ok   reactions read
ok   - only exactly their form
ok   - one with nobody left in it, left out
ok   - after a tab, on their message's line (2026-10-29)
ok   - an encrypted one's apart from it, so it can still be opened
ok   - after a message with a line break
ok   - a message only ending like them, or with a tab typed, is words
ok   - none, none shown
ok   reactions as shown - who, how many, one's own
ok   reacting - given, the same again taken off, another replacing it
ok   - sent as an edit to its digits

== polls =======================================================
ok   a poll's message - the question, then each option after its letter, one line each, empty ones left out
ok   - read back as a poll
ok   - posted after "P\r", as written or as sealed
ok   - read back with its prompt prefix as a poll, and sealed as the chat seals one
ok   - ten at most, A to J, each its reaction in turn
ok   not a poll - plain words, one option, a line with no letter, letters out of order, no question
ok   what is wrong with one - none, no question, too few, too many, the same twice
ok   the votes - counts and shares, one's own, the leader; a reaction that is no option left out
ok   - none yet
ok   when voting closes - in an hour and in a week rounded up to five minutes, five today, nine tomorrow
ok   - five today left out once it is less than an hour off
ok   how long, in words
ok   the close said - when, and how long until then; one passed
ok   the line under a poll - how many of how many have voted, and how long is left
ok   a poll started, said as one notice - from its close; none for anything else
ok   a poll's room in place of its message box - before voting, voted, its owner
ok   a room's name from a poll's question - what a name may have, cut at a word to fit; none where nothing would do
ok   the poll dialog's problems - everything missing, each said
ok   - options the same, a name that cannot be one, a close passed; in an open room no voters or name asked
ok   a closed poll's outcome - the most votes, a tie, none
ok   the node busy with another message - tried once more
ok   - not a room's messages that only say the same words
ok   the node too busy to answer - its lock, a script or the session's last request; not a session it doesn't know, nor a message
ok   a message refused as the node was busy - tried again only where it had not gone in
ok   - a join and a room's first read tried again; what is only new, and the rooms, left to the next poll
ok   - a new room refused as the node was busy
ok   - its name taken told apart
ok   - made, but not all that follows done
ok   people invited in groups the node takes
ok   - those invited to it already told apart
ok   - a room changed or left tried again - but not one changed already
ok   - nor where the lock leaves it unknown
ok   - people invited again, as none were
ok   - nothing else
ok   a sign in tried again as the node is busy - said
ok   a session gone from the node told apart from any other refusal, or words in a message
ok   a lost node tried every 5 seconds for a minute, then less often, to every 30
ok   when the node started, from how long it has been up
ok   the account last signed in here, only as it is kept
ok   a message as drawn, but for its reactions - changed when edited, deleted or pinned since
ok   - on someone else's message only, not deleted - one for some only too (2026-11-05)
ok   - nor on one between two as a direct message is (2026-11-06)

Private messages between two, posted "for=~<other>" (2026-11-06):
ok   the sender "_<sender>_<other>_" read as the two
ok   - not any other sender
ok   a fetched line from one - its sender, who it is between, and private
ok   - an ordinary line has no pair
ok   - one deleted by its sender (edited to blank)
ok   posted to one person as between the two
ok   a call's offer split - each part small enough to seal, and in order
ok   - an end has no data, in one part
ok   - read back, with who sent it
ok   - not a call: ordinary text, a kind not known, a part past the last, too many parts, a short id, no sender
ok   a call's state - the offer joined once every part is there, then its answer
ok   - busy, from the one called - not from the caller
ok   - the parts in any order, and one sent twice counted once
ok   - an answer, or a decline, from the caller themself is not taken; an end from either is
ok   - not taken when the node names someone else as its sender - the caller's own offer shown as the other's does not ring
ok   - an answer or end with no offer seen is not a call; nor anyone's but the two; nor an offer gone stale
ok   - the call going is taken however long ago it began: its end an hour on
ok   - two answers, from two devices of the one called, not joined into one
ok   - how long ago by the node's clock: an offer sealed an hour fast rings, one posted long ago does not
ok   - a message sealed long before the node posted it not taken - an old offer posted again; a device's clock an hour out is
ok   - a renewal from the caller, its answer from the one called - the latest of each; not the other way round
ok   - a call given up for the other's, the two calling at once, has no line of its own
ok   - renewals not shown
ok   a call through LiveKit (2026-12-01) - its offer the call's media key after "=", its answer "=" alone
ok   - a description (peer to peer) has no key, nor does a key of the wrong length or kind
ok   - the offer and answer as call messages, read back whole
ok   a voice call through LiveKit (2026-12-09) - its key after "==", read back whole; a video call's not voice
ok   - peer to peer, a voice call's description has no video
ok   - crossing one's own: answered at once only if it asks for no more - a camera, or an address
ok   - the ring: voice or video, or not yet known; peer to peer said
ok   - a camera tried again only if it was busy or slow
ok   - and why the call is without it
ok   - the caller's ringing: peer to peer said, and their phone rung
ok   - the call menu: to begin a call, or join one going
ok   - the other in the LiveKit room, by name or identity
ok   a call's length
ok   a call's lines in the conversation - the call, a decline, busy, its end with how long; the rest not shown
ok   - a call's end sent by both sides shown once, the first
ok   the node's call relay - STUN and TURN on its own host, with its credentials
ok   - an address as the page has it, IPv6 in its brackets
ok   - at the relay's own address when the node gives one - not the page's host
ok   - on the relay's own port when the node gives one - after its address, or after an empty line
ok   - "3478:5349" (the turn_port setting) - TLS on the second, at the page's host by name only; a bad one, no relay
ok   - spaces at a line's ends read anyway (2026-12-01: a pasted answer had them)
ok   - none when the node has no relay, or answers otherwise, or the host is odd
ok   a call's description with ways to reach this device, or none gathered (2026-12-01)

group calls
ok   a group call's messages - made and read back
ok   - not one: a one-to-one call's, another kind, a bad id or name, something after it
ok   the call going - begun, by whom and when the node posted it
ok   - none once ended, by anyone, whichever call it was joined by
ok   - begun again after an end
ok   - not one sealed as someone else, nor one begun over four hours ago, nor other messages
ok   - four hours to the second still going
ok   who may begin a call - anyone where anyone may post; the owner or admin where only the owner may; nobody where none may
ok   a group call told - one new since the last look, begun by someone else, while not in a call
ok   - not one found on the first look, one already known, one's own, one while in a call, nor none going
ok   a call on a conversation's row - ringing until answered, either way; going once answered, or a group call there
ok   - nothing for a call in another conversation, nor with none
ok   a group call's lines in the room, and who is in it
ok   a call's tiles sized to fill (2026-12-01) - one alone, two side by side, 2 by 2, 3 by 3, then 4 across
ok   who is large in speaker view - pinned, else speaking, else as before, else the first; none alone
ok   - the rest under it, six to a row
ok   the node's call answer - LiveKit's address, a token and its room's name
ok   - an https address too, as the node's setting allows
ok   - none on a node without LiveKit; refused, an error or anything else null
ok   whether the node has group calls - its LiveKit address set, none, or not known
ok   - an address from the node's config file, not checked as a setting is - ws or http too
ok   the call server as host and port - its own, or its scheme's; nothing for an address not understood
ok   leaving the page would end a call - one made, taken or going, or a group call; not one only ringing here
ok   a call's floating window - one across for one, two for up to four, three after
ok   a black video in a group call said on its tile - not decrypting, or paused for a slow connection
ok   - each tile's video in the call's Technical details: arriving, drawn, playing; a camera off, or nothing yet, said
ok   - a browser that won't play the call until tapped
ok   - a join that failed, its media, its token refused, or a call lost, each naming it; one in the browser naming none
ok   - which, from what LiveKit threw - ICE a word, not in "device" or "service"
ok   your screen shared, said on your small picture of it (2026-12-03) - what the browser says was picked, else your screen
ok   a call's microphones - Chrome's own names left out, the default the one "default" names, the one in use chosen
ok   - speakers begin with the system's own, chosen until one of them is
ok   - cameras not named yet numbered, the first the default
ok   - "default" alone kept; none of a kind, or nothing, none
ok   - the speaker kept, where it still is; else none, the browser's own choice
ok   - "default" naming none of the others listed itself, first
ok   a microphone's level in bars of ten - none for silence, all at -10 dB and over
ok   - hearing anything at all - a working microphone's quiet room is heard, nothing not
ok   the devices kept for calls - only the three kinds, each an id

the theme
ok   light, dark or as the device is set (2026-12-01) - anything else kept is the device's
ok   - stepped through in turn, back to the device's
ok   - said

Notifications offered
ok   offered once a message came while away - the browser's where it has them, else a phone's alerts, once

About
ok   the node's version as it says it - numbers and dots only, else none

Who is typing
ok   typing - a "!" after the count, the count, read point and key id still read
ok   - said, leaving out your own: one, two, three, then several
ok   the node told while the box has words, at most every 4 seconds; taken back once emptied
ok   taken from a read's member line only - an error or nothing keeps what was known

Newer pages on the node
ok   a page's files - this node's scripts, styles, form and page, once each; not pictures, a query or another origin
ok   the node's answer read - and nothing from none, an error or no answer
ok   what changed - older counts too; one missing from either answer doesn't

All checks passed.
