User Interface via Console
--------------------------

The simplest UI implementation used in "ciyam_client" and by several other CIYAM testbed applications such as
"test_numeric" is a console UI which is provided by what is called the "console command handler" (which forms
a part of the CIYAM "base" library).

The features provided by the console command handler support the creation of console scripts that can include
conditional statements, looping and string manipulation along with supporting a unique interpreted functional
programming language known as FISSILE.

Note that by convention the ".cin" file extension is used for CIYAM console scripts. These scripts can either
be designed for interactive or non-interactive usage.

Environment Variables and System Commands
-----------------------------------------

One key feature of the CIYAM Console UI is that the '~' character is a prefix for invoking any system command
(such as as an external shell script or program) and as the console command handler also supports environment
variables these can be used to pass information from the console session to external scripts and/or programs.

Assuming we have a script file (called "x") that contains the following:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
[x]
echo "TEST is: $TEST"
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

From a "console command handler" (such as ./test_numeric for example) you can execute this script with this:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
> ~./x
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

assuming that "x" is in the CIYAM src directory (and has its execute permission set) you should see:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
TEST is:
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

this can then be repeated after assigning the value ABC to TEST from the console as follows:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
> TEST=ABC

> ~./x

TEST is: ABC
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

When using the "ciyam_client" console the following environment variable names are used internally (which are
essential for creating many useful CIYAM scripts):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
ERROR (the result of the first error returned by the server for the session)
OUTPUT (the result of the last successfully executed session command which can of course be empty)
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

An environment variable can be assigned to the content of an external file in the following manner:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
> TEST=@file:modules.lst.default
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

and the value of an environment variable can be displayed using the '#' command (the console "echo" command):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
> #Now TEST is $TEST
Now TEST is Meta
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Another feature of the "@file" environment variable assignment function is that if the first character of the
file name is "~" then what follows will be executed as a system command whose output (both stdout and stderr)
will be assigned to the variable.

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
> TEST=@file:~wc -l config.info.default

> #$TEST
12 config.info.default
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

It should be noted that when using the '~' character to either directly (or indirectly via "@file:~") execute
a system command the environment variable SYSTEM_RETVAL will be assigned to the exit code (or exit status) of
the system command (with the value 0 if the command was successful).

Console Command Prefixes
------------------------

There are a number of special console command prefixes that can be used and although they will generally work
with all programs that implement a console command handler some (such as the '.' prefix) may not work so well
with programs other than "ciyam_client" (as apart from regression tests all CIYAM console scripts are written
for usage only by "ciyam_client").

Prefixes are a single character (surround by single quotes here) as follows:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
'@' - Conditional command prefix (covered in the next section).
'#' - Echo whatever characters that follow (after environment variable replacements).
';' - Ignore whatever characters that follow (i.e. this is simply used for comments).
' ' - Use this as a prefix for any normal command in order to not have the command line recorded in history.
'_' - Use this as a prefix for any normal command in order prevent $ (or %) environment variable expansions.
'.' - Use this as a prefix for any normal command to suppress command output (OUTPUT var is still assigned).
'-' - Use on its own to not record the command line if identical to the prior one (else is the same as ' ').
'+' - Use on its own to record repeated lines in the command line history (or as a prefix just the current).
'<' - Use this prefix followed by a file name (with optionally any arguments) for executing an input script.
'>' - Use this prefix followed by a file name to redirect command output to that file (use no name to stop).
'~' - Use this prefix to execute what follows as a "system" command (such as an external script or program).
'*' - Use this prefix for executing a FISSILE command (being a functional programming interpreted language).
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

If the echo prefix is doubled (i.e. "##") then the echo will only occur if progress output is being permitted
(it can be switched off for "ciyam_client" with the "-no_progress" option). The echo output is also unescaped
so that "#\\#123" would echo "#123" whether or not progress output is permitted.

It should be noted that the '<' prefix can be doubled up (i.e. "<<") in order to place every script line read
into history and the '>' prefix can be doubled up (i.e. ">>") in order to append command output to an already
existing output file (rather than truncating any such existing output file).

Environment variables that are set in an input script will be restored after it has been executed but if some
environment variable values are intended to be obtained from the input script then they need to be listed via
the "@retain" command (other than ERROR and OUTPUT which are never restored).

Space prefixing to prevent history is only applicable for interactive sessions and all leading spaces will be
automatically trimmed for ".cin" scripts (so can and should be used to improve readability).

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
@retain COMBINED,REVERSED
<channel_identity.cin abc123def aaa121aaa
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

From within the input script (i.e. channel_identity.cin) the command "@retain" will output the variable names
that will be retained for the "caller" and use "@retain *" from the caller for all set values to be retained.
After the input script has been processed the "@retain" value is cleared (so it needs to be set prior to each
relevant input script line).

It should also be noted that '-' and '+' are intended for usage in an interactive console session in order to
enable the session to behave as though it was input being read in from a script (where repeated commands will
normally be kept in the history in order to correctly behave in loops).

The following prefixes are designed for use with interactive scripts:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
'^' - Use this for a simple pause that waits for a key to be pressed (suffix with a custom prompt).
'&' - Use this for either single key selection of choices or a general user appended command input.
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

For '^' if the custom prompt begins with "X=" (such as "^10=") then pausing will automatically complete after
X seconds when no key is pressed.

If no explicit seconds are set then a CIYAM_PAUSE_SECONDS value (if present) will be used (although a seconds
"countdown" will only be displayed for explicit second values).

To see the seconds countdown but use the CIYAM_PAUSE_SECONDS value use "^0=" as the custom prompt prefix.

If a pause prompt had been displayed and a key had been pressed (rather than a seconds "countdown" finishing)
this can be detected with the CIYAM_KEY_WAS_PRESSED environment variable (which can be useful for scripts).

For user input the following is a selection choice example (sets/clears the environment variable "CONT"):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
> &Continue? [CONT:Yes==1|No=!NO] (hit 'y', 'Y' or Enter else hit 'n' or 'N')
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

whilst this is a simpler user appended command input example to set the TEST variable to any arbitrary text):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
> &Test is (enter text value): :TEST=
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

It should be noted that if the environment variable CIYAM_USE_DEFAULT is present then selection choices which
include a default option (such as "Yes==1" in the above Continue example) will have the default option chosen
automatically (so can be used to help automate certain application protocol scripts).

If not using CIYAM_USE_DEFAULT then CIYAM_DEFAULT_SECONDS can be provided to select the default choice option
after a specific number of seconds (for this case a seconds "countdown" will appear after the choice prompt).

In order to better illustrate usage of pause and progress handling the following bash script is used for each
of the "ciyam_client" executions (noting that the CIYAM application server must be running):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
vi x
'''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''
#!/bin/bash
echo "(Starting)" >xx
for i in {1..10}; do
 echo -n "." >> xx
 sleep 1
done
echo "" >>xx
echo "(Finished)" >>xx
'''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''
chmod a+x x

Example 1:
(./x &) && ./ciyam_client -quiet -exec="<file_progress.cin xx Finished"

This will clear the terminal and initially output something similar to the following:
[xx]
(Starting)
.
Press any key to quit...

Further "dots" on the third line will be output and (if no key is pressed) will finish with this output:
[xx]
(Starting)
..........
(Finished)
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

In this example the "file_progress" application protocol script is using CIYAM_PAUSE_SECONDS and looping with
each repeat clearing the terminal again and calling "cat xx".

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Example 2:
(./x &) && ./ciyam_client -quiet -no_pause -exec="<file_progress.cin xx Finished"

Initial output will be similar to the following:
[xx].

Further "dots" after "[xx]" will appear until they are erased and the script finishes with this output:
[xx]
(Starting)
..........
(Finished)
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

In this example CIYAM_NO_PAUSE is used to detect the "-no_pause" option in order to then output only progress
"dots" (after "[xx]") until completion when the dots are erased and a (one off) "cat xx" occurs.

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Example 3:
(./x &) && ./ciyam_client -quiet -no_pause -no_progress -exec="<file_progress.cin xx Finished"

There is no output initially and even whilst processing but instead only the following final output:
(Starting)
..........
(Finished)
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

This example is perhaps more likely what might be used when the output is to be redirected although the final
example illustrates another approach for redirection.

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Example 4:
(./x &) && ./ciyam_client -quiet -monitor -no_pause\
 -exec="<file_progress.cin xx Finished" >xxx && echo "" && cat xxx
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Output will appear to be identical to example 2 but the actual content of "xxx" is identical to example 3 (so
the "-monitor" option outputs "[xx]" and the progress "dots" to the console). Thus the use of "-monitor" will
enable progress to be output to the console whilst non-progress output is being redirected to a file.

Console Command History
-----------------------

The console command handler automatically keeps a list of previously entered commands (use the ' ' prefix for
omitting a command from being included in history) although this list is restricted in size (in order to stop
long running sessions from consuming too much memory due to this feature).

To see the history list simply type a '!' character and to execute a specific command in the list follow this
character with the history list entry number. The number 0 is reserved to mean "rest of range" and if "!0" is
entered then all commands in the list will be re-executed in order.

If an execute history command is followed by a '#' character and another number (e.g. !3#2) then two commands
of the history will be executed starting from the third command. Thus "!1#0" executes all history commands in
the same way as "!0" would but "!3#0" would execute all history commands starting from third one. If this '#'
character is appended immediately after the '!' prefix then the last X commands will be executed (thus "!#10"
would execute the last ten history commands). In this manner "!!" is actually the same as "!#1" which results
in the last history command being executed.

If a '-' prefix is used before the history list entry number then instead of being executed the commands will
be removed from the history list (noting that this will potentially renumber some or all of the list). As the
zero value is again used to mean "all of range" the command "!-0" will remove all history (and just like "!!"
the command "!!-" is the same as "!!-#1" which results in the last history command being removed).

To write the history command list to a file called "x" you would simply issue the command "!>x" (or "!>>x" to
append the history command list to "x" if it is an existing file).

It should be noted that history execution and/or removal commands are not included in the command history.

Conditional Command Handling
----------------------------

One of the useful features of the console command handler are its special conditional tests (which start with
the '@' character) which can be used to form "if .. else .. endif" statements such as the following:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
#edit x.cin

.system_variable @os
@ifeq "$OUTPUT" "Linux"
   #This is a Linux OS
@else
   #This is not a Linux OS
@endif
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

In this case the OUTPUT environment variable is being set to the value of the system variable "@os" and which
is then being checked using the "@ifeq" conditional statement (which tests two string values).

Assuming that the CIYAM application server is running this could be run as follows:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
./ciyam_client -quiet -no_prompt < x.cin
This is a Linux OS
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Along with "@ifeq" there is also "@ifneq" (which is an opposite conditional test) and there are also two more
conditional tests "@ifdef" and "@ifndef" which test whether (or not) an environment variable has a value.

These can be particularly useful for handling errors such as is being done in the following script:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
#edit x.cin

storage_init Sample
@ifndef $ERROR
   #(init Sample)
@endif
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

It should be noted that CIYAM script conditional statements can be nested and "@{" and "@}" are available for
optional "conditional block" marking (useful for editors that allow you to jump between matching braces). The
following sample scripts should be copied into a file (such as "x.cin") and then executed as per those above.

For comparison tests and to create a "ladder" of conditions "@if" and "@elif" can also be used as follows:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
@ifdef $ARG
@{
   @if "$ARG" = "a"
      #(is "a")
   @elif "$ARG" = "b"
      #(is "b")
   @elif "$ARG" > "x"
      #(is > "x")
   @else
      #(is <= "x")
   @endif
@}
@endif
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

For numerical comparison tests each operator needs to be prefixed with a "#" character as per the following:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
@ifdef $ARG
@{
   @if "$ARG" #= 0
      #(is 0)
   @elif "$ARG" #= 1
      #(is 1)
   @elif "$ARG" #< 0
      #(is < 0)
   @elif "$ARG" #> 5
      #(is > 5)
   @else
      #(is <= 5)
   @endif
@}
@endif
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Basic logical operators are also supported as follows (where non-numerics are only false if string is empty):

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
@if "$ARG1" & "$ARG2"
   #(both ARG1 and ARG2)
@elif "$ARG1" | "$ARG2"
   #(either ARG1 or ARG2)
@endif

@if "$ARG1" #& "$ARG2"
   #(both ARG1 and ARG2 non-zero)
@elif "$ARG1" #| "$ARG2"
   #(either ARG1 or ARG2 non-zero)
@endif
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Labels and Looping
------------------

Along with conditional statements the '@' prefix can also be used to identify a "label" and to cause commands
to be skipped until a label has been reached. Along with an "execute all history starting from label" command
this allows CIYAM scripts to perform looping (which can be nested).

The following is an example of a simple loop that will output the numbers 0 to 9:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
I=0

@label NEXT

@:LOOP

@ifeq $I 10
   @label DONE
@endif

@skip

@:NEXT

#$I
I=@$I+1

!!@:LOOP

@:DONE
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

The "@label" command is what determines which commands are skipped over when the "@skip" command is executed.
And the "!!@:LOOP" special history execute command will scan backwards for the "@:LOOP" label to then execute
all of the history (including the actual !!@:LOOP command itself) only stopping when the "@skip" command will
cause the commands to no longer be repeated (which is the case when "$I" equals "10" with "@label DONE" being
conditionally executed causing the "@skip" to ignore the loop waiting for the "@:DONE" label to be reached).

Another simplistic looping approach that is suitable for small "list files" is as follows:

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
@label NEXT

MNEMONICS=@file:~grep "^un" mnemonics.txt

@:LOOP

@ifeq "$MNEMONICS" ""
   @label DONE
@endif

@skip

@:NEXT

#%MNEMONICS:1%
MNEMONICS=%MNEMONICS:-1%

!!@:LOOP

@:DONE
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

In the example above all mnemonics beginning with "un" are first read into the MNEMONICS environment variable
and in the loop the first line of MNEMONICS is being output (i.e. #%MNEMONICS:1%) after which this same first
line is removed from the variable (i.e. MNEMONICS=%MNEMONICS:-1%).

For larger files the special "@deque" session variable is recommended with the following example illustrating
how it could be used to output all mnemonic words that contain "and". Usage of both "commence" and "complete"
is optional for this example but is necessary if needing to nest "@deque" usage (such as where a script calls
another that is also using the "@deque" session variable).

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
@label NEXT

.session_variable @deque commence
.session_variable @deque "@mnemonics.txt"

@:LOOP
.session_variable @deque front
NEXT_LINE=$OUTPUT

@ifeq "$NEXT_LINE" ""
   @label DONE
@endif

@skip

@:NEXT

TEST_LINE=@repstr:and/:$NEXT_LINE

@ifneq "$NEXT_LINE" "$TEST_LINE"
   #$NEXT_LINE
@endif

.session_variable @deque pop_front

!!@:LOOP

@:DONE

.session_variable @deque complete
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

For even larger files a special environment variable assignment function "@line" can be used in order to open
a file and read the first line and when used without a file name in order to read the next line of the file.
To determine whether or not an empty line is the EOF uses "@line:?" which will return nothing if is EOF.

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
@label NEXT

NEXT_LINE=@line:mnemonics.txt

@:LOOP

@ifeq "$NEXT_LINE" ""
@{
   CHECK=@line:?
   @ifndef $CHECK
      @label DONE
   @endif
@}
@endif

@skip

@:NEXT

TEST_LINE=@repstr:and/:$NEXT_LINE

@ifneq "$NEXT_LINE" "$TEST_LINE"
   #$NEXT_LINE
@endif

NEXT_LINE=@line:

!!@:LOOP

@:DONE
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
