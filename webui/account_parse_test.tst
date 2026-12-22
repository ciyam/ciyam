
== codes =======================================================
ok   the server's own form
ok   in capitals, with spaces
ok   without its hyphens
ok   a letter short
ok   a digit is not a code
ok   nothing
ok   a PIN

== what the server says to a code or a PIN =====================
ok   a code, just used - a new PIN, no username
ok   a PIN with the username admin chose
ok   a PIN with a suggested username
ok   a name that is not a valid username is not offered
ok   a PIN that already has a password - a device token
ok   an unknown PIN
ok   anything else
ok   nothing

== people ======================================================
ok   admin first, then by name, then unclaimed by PIN
ok   a row
ok   admin is not in the review - added from the session
ok   nobody, and no session
ok   Windows line ends
ok   keys - none, not backed up, backed up; none for one unclaimed
ok   - said under the name
ok   disabled - inactive, the mark taken off, no keys said, among the others by name
ok   - their PIN and username still taken
ok   unclaimed with a name waiting - still unclaimed and nameless, by PIN, the name kept apart
ok   - as People shows it
ok   - a name waiting not given to another account, set or suggested; only a suggestion beside a suggestion

== a PIN admin chooses =========================================
ok   both
ok   a suggestion
ok   a PIN alone
ok   a username alone
ok   neither - a random PIN
ok   fine
ok   both empty is fine
ok   a short PIN
ok   a PIN in use
ok   a bad username
ok   a username in use

== a new username and password =================================
ok   fine
ok   no username
ok   too short a password
ok   not the same twice

== the address in the QR code ==================================
ok   the code after #
ok   read back
ok   read back, typed oddly
ok   a bad code still opens Welcome, empty
ok   #welcome
ok   nothing

== a device token the node has never seen ======================
ok   the server's words
ok   anything else
ok   a saved password refused - the password or the device, nothing else

== a code or PIN the node does not know ========================
ok   a code
ok   a PIN
ok   without the prefix
ok   a username that is someone's display name
ok   anything else is passed on
ok   nothing
ok   a display name in use
ok   one that is a username
ok   - refused by the web session
ok   - one's own
ok   any other passed on

== this account's devices ======================================
ok   each device, this browser first
ok   - each with its name, where its browser gave one
ok   a device signed out - its session twenty zeros
ok   - signed in: Sign out, or Block; signed out: Block; this browser neither
ok   - each asked first, as it is
ok   - and what each says once done
ok   - a named one said by its name too
ok   with Windows line ends too
ok   Devices: this one and those with a session listed, the signed out folded
ok   - this device's kind, from what its browser says
ok   nothing, or anything else, is none

== your keys ===================================================
ok   the card's state - from this browser and the node
ok   - keys in an older form, as none - set up again
ok   - an error, or not locked keys, unreadable
ok   - guarded keys read as keys; a bad guard unreadable
ok   - a marked guard read as keys; any other ending unreadable
ok   the last step of joining - what keys are for, then set up
ok   - set up from the administrator: no words to keep, the administrator can make them again
ok   words to check back - three different, in order
ok   a public key as pasted - capitals, spaces, broken over lines
ok   a contact code - the name as hex, an "I", padded to 25, then the key
ok   - none for a name or key that cannot be one, or too little padding
ok   reading one - the console's, ours, and one copied with spaces, a break and capitals
ok   - not one: a bare key, the wrong length, no "I", a name that isn't a username, a short key
ok   adding someone - fine
ok   - not a code, your own key or name, one already kept, or theirs under another name
ok   in the chat's exchange with someone - theirs fine; another's, or not one, said
ok   the keys kept, by name, shortened
ok   who has just added you - a name a line; no one; an older node's error names no one
ok   My account's sections, in order - admin's too (2026-12-15)
ok   - the one an address asks for, else the first
ok   - Your files asked for
ok   the room keys kept - said under them, or none yet
ok   - listed by name, then number; one not in the listing last, by number (2026-11-04)
ok   another device - the ask, this page with its public key after #
ok   - read back, whole, after # only, or pasted broken over lines in capitals
ok   - the reply, read back
ok   - not one: the old address with the access key, a key too short, a reply with no check, nothing
ok   keys from the administrator - the ask and the answer, each its own kind
ok   - the answer opens where their code was made - the page at their address, else this page
ok   - an answer with an access key's length not taken as one, nor another device's with an entropy's
ok   in one scan - the codes with their secret, read back; a secret of the wrong length not taken
ok   - what is left on the node, and read back as the answer of the code's own kind - not the other's
ok   a claim not signed in - said why, with the way on
ok   admin's keys at set up or recovery - made, opened, left, or not made
ok   the node's words said plainly under Your keys - admin's; nothing for everyone else, never offered them
ok   Give keys - everything it lacks, by field, at once
ok   - another device's code not taken for theirs; all there, nothing
ok   - with the people key kept, only their code (2026-11-16: no password)
ok   the exchange in two steps - the same steps on both devices, each said for whoever holds it
ok   - the person's first step says to show their code, then Next; the administrator's second says the person presses it
ok   - in one scan: no steps (2026-11-20); the keys sent, and the code shown back only if they don't arrive
ok   a person's own alerts - their topic and the ntfy server, as an address; none; anything else not taken
ok   xor of two hex strings - and back
ok   - not the same length, or not hex
ok   moving - the old phone's code, its secret after the #, read back; anything else not one
ok   - the check code both phones show: four digits from the hash, leading zeros kept; nothing from anything else
ok   - the accounts that can move: saved with a password, in the order saved
ok   - what moves with them: their own, the browser's settings; never another account's, nor the browser's own state
ok   - as text: the device, the accounts and their keys; read back as it was
ok   - the extras only as they fit; none if even what's needed doesn't; no device, or no account, nothing
ok   - not taken: not JSON, an account without its password, a key that mustn't move, another account's, a PIN twice
ok   - how the place on the node stands, as the old phone is told
ok   - the new phone's report: signed in, and the rest not - only of the accounts sent
ok   - what the old browser forgets: the moved accounts' own; with none left, all but its kept files
ok   - names said together

== your picture ================================================
ok   the middle square, as wide as the shorter side - landscape, portrait, square, nothing
ok   named for what the browser made - a WebP, else a JPEG
ok   found among the person's files - the WebP first; none; another file named like it doesn't count

== pictures of people ==========================================
ok   the node's answer - each person's file and when it changed; none; a line that isn't one left out
ok   the names asked - each once, only those that can be someone's, in asks of at most so many
ok   pictures by their kind, any case; the rest downloaded
ok   sizes for people - in thousands, as the units mean; one that would round to 1000 said in the next
ok   an upload refused - empty, or more than the node takes; the limit not known lets it be tried
ok   a file's address - its owner's folder by (0), every part of the name encoded, the session after

All checks passed.
