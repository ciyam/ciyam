Error: unexpected missing condition before block start at line #1
Error: unexpected conditional block finish at line #2
Error: unexpected missing condition before block start at line #5
cond_no_block
cmd_before_nested
Error: unexpected missing condition before block start at line #14
cond_is_block_1
cond_is_block_2
cond_is_nested_1
cond_is_nested_2
cmd_after_nested
Error: unexpected non-endblock found before 'endif' at line #23
cmd_after_block
Error: unexpected non-endblock found before 'else' at line #26
session_variable @progress_total 100000
session_variable @progress_count 0
session_variable @progress_value
0%
session_variable @progress_count 1
session_variable @progress_value
0.001%
session_variable @progress_count 5
session_variable @progress_value
0.005%
session_variable @progress_count 10
session_variable @progress_value
0.01%
session_variable @progress_count 15
session_variable @progress_value
0.015%
session_variable @progress_count 55
session_variable @progress_value
0.05%
session_variable @progress_count 100
session_variable @progress_value
0.1%
session_variable @progress_count 200
session_variable @progress_value
0.2%
session_variable @progress_count 250
session_variable @progress_value
0.25%
session_variable @progress_count 275
session_variable @progress_value
0.27%
session_variable @progress_count 276
session_variable @progress_value
0.276%
session_variable @progress_count 277
session_variable @progress_value
0.277%
session_variable @progress_count 280
session_variable @progress_value
0.28%
session_variable @progress_count 290
session_variable @progress_value
0.29%
session_variable @progress_count 300
session_variable @progress_value
0.3%
session_variable @progress_count 350
session_variable @progress_value
0.35%
session_variable @progress_count 400
session_variable @progress_value
0.4%
session_variable @progress_count 500
session_variable @progress_value
0.5%
session_variable @progress_count 1000
session_variable @progress_value
1%
session_variable @progress_count 2000
session_variable @progress_value
2%
session_variable @progress_count 3000
session_variable @progress_value
3%
session_variable @progress_count 5000
session_variable @progress_value
5%
session_variable @progress_count 99000
session_variable @progress_value
99%
session_variable @progress_count 99010
session_variable @progress_value
99%
session_variable @progress_count 99020
session_variable @progress_value
99.02%
session_variable @progress_count 99025
session_variable @progress_value
99.025%
session_variable @progress_count 99050
session_variable @progress_value
99.05%
session_variable @progress_count 99100
session_variable @progress_value
99.1%
session_variable @progress_count 99200
session_variable @progress_value
99.2%
session_variable @progress_count 99500
session_variable @progress_value
99.5%
session_variable @progress_count 99900
session_variable @progress_value
99.9%
session_variable @progress_count 99990
session_variable @progress_value
99.99%
session_variable @progress_count 99999
session_variable @progress_value
99.999%
session_variable @progress_count 100000
session_variable @progress_value
100%
session_variable @progress_*
@progress_count 100000
@progress_fracs 3
@progress_prior 100000
@progress_total 100000
@progress_value 100%
session_variable @progress_clear
session_variable @progress_*
@progress_count 0
@progress_fracs 0
@progress_prior 0
@progress_total 0
@progress_value 100%
system_variable @keyed_test:aaa xxx
system_variable @keyed_test:bbb xxx
system_variable @keyed_test:bbb yyy
system_variable @keyed_test:ccc zzz
system_variable ?@keyed_test
1
system_variable ?@keyed_test:a
system_variable ?@keyed_test:aa
system_variable ?@keyed_test:aa*
1
system_variable ?@keyed_test:aa?
1
system_variable ?@keyed_test:aaa
1
system_variable ?@keyed_test:???
1
system_variable ?@keyed_test:??b
1
system_variable ?@keyed_test:??c
1
system_variable ?@keyed_test:??d
system_variable @keyed_test:ccc
zzz
system_variable @keyed_test:bbb
yyy
system_variable @keyed_test:aaa
xxx
system_variable @keyed_test:ddd
system_variable @keyed_test
aaa xxx
bbb yyy
ccc zzz
session_variable @index_keyed_items 1
system_variable @keyed_test
aaa
bbb
ccc
system_variable @keyed_test:aaa 111
system_variable @keyed_test:ccc 333
system_variable @keyed_test
aaa 111
bbb yyy
ccc 333
system_variable @keyed_test:aaa ""
system_variable @keyed_test:bbb 222
system_variable @keyed_test:ddd 444
system_variable @keyed_test
bbb 222
ccc 333
ddd 444
system_variable @keyed_test ""
system_variable @keyed_test
system_variable @keyed_test*
system_variable @keyed_test:aaa xxx
system_variable @keyed_test:bbb xxx
system_variable @keyed_test*
@keyed_test (2)
system_variable @keyed_test:aaa ""
system_variable @keyed_test*
@keyed_test (1)
system_variable @keyed_test:bbb ""
system_variable @keyed_test*
system_variable @queue_test abc
system_variable @queue_test*
@queue_test abc [+0]
system_variable @queue_test def
system_variable @queue_test ghi
system_variable @queue_test*
@queue_test abc [+2]
system_variable @queue_test
abc
system_variable @queue_test
def
system_variable @queue_test
ghi
system_variable @queue_test
system_variable @queue_test aaa
system_variable @queue_test bbb
system_variable @queue_test ccc
system_variable @queue_test*
@queue_test aaa [+2]
session_variable test_1 1
session_variable test_2 2
session_variable test_3 3
session_variable test_?
test_1 1
test_2 2
test_3 3
session_variable test_? ""
session_variable test_*
session_variable @queue_test @system
session_variable @queue_test*
@queue_test aaa [+2]
session_variable @queue_test @system
session_variable @queue_test*
@queue_test aaa [+5]
system_variable @queue_test *
aaa
bbb
ccc
session_variable @queue_test *
aaa
bbb
ccc
aaa
bbb
ccc
session_variable @queue_test aaa
session_variable @queue_test bbb
session_variable @queue_test ccc
session_variable @queue_test *
aaa
bbb
ccc
session_variable @deque "~$OUTPUT"
session_variable @deque
aaa
bbb
ccc
session_variable @deque ""
session_variable @queue_test ccc
session_variable @queue_test bbb
session_variable @queue_test aaa
session_variable @queue_test @deque
session_variable @deque
ccc
bbb
aaa
session_variable @deque ""
session_variable @queue_test *
session_variable @queue_test ccc
session_variable @queue_test bbb
session_variable @queue_test aaa
session_variable @queue_test @set
session_variable @set
aaa
bbb
ccc
session_variable @set ""
session_variable @queue_test *
session_variable @queue_test aaa
session_variable @queue_test bbb
session_variable @queue_test ccc
session_variable @queue_test ddd
session_variable @queue_test eee
session_variable @queue_test fff
session_variable @queue_test ggg
session_variable @queue_test hhh
session_variable @queue_test iii
session_variable @queue_test jjj
session_variable @limit_queue_items 2
session_variable @queue_test *
aaa
bbb
session_variable @limit_queue_items 3
session_variable @queue_test *
ccc
ddd
eee
session_variable @queue_test *
fff
ggg
hhh
iii
jjj
system_variable @queue_test aaa
system_variable @queue_test bbb
system_variable @queue_test ccc
system_variable -quoted @queue_test *
"aaa"
"bbb"
"ccc"
system_variable @queue_test aaa
system_variable @queue_test bbb
system_variable @queue_test ccc
system_variable -p=-- @queue_test *
--aaa
--bbb
--ccc
system_variable @queue_test aaa
system_variable @queue_test bbb
system_variable @queue_test ccc
system_variable "-p=-- " -quoted @queue_test *
-- "aaa"
-- "bbb"
-- "ccc"
system_variable @qs_mc_test 1
system_variable @queue_test a
system_variable @queue_test aa
Error: Maximum size for 'test' items may not be exceeded.
system_variable @queue_test aaa
Error: Maximum size for 'test' items may not be exceeded.
system_variable @qs_mc_test 2
system_variable @queue_test aa
system_variable @queue_test aaa
Error: Maximum size for 'test' items may not be exceeded.
system_variable @qs_mc_test 3
system_variable @queue_test aaa
system_variable @queue_test *
a
aa
aaa
system_variable @session_@queue_test 1
system_variable @queue_test aaa
system_variable @queue_test bbb
system_variable @queue_test ccc
system_variable @qs_mc_test 2
system_variable @queue_test ddd
Error: Maximum size for 'test' items may not be exceeded.
system_variable @qs_mc_test ""
system_variable @qs_ni_test 3
system_variable @queue_test ddd
Error: Maximum number of items for 'test' are already queued.
system_variable @qs_pf_test 1
system_variable @queue_test ddd
system_variable @queue_test eee
system_variable @queue_test *
ccc
ddd
eee
session_variable @queue_test *
ccc
ddd
eee
system_variable @session_@queue_test ""
session_variable @queue_test abc
session_variable @queue_test def
session_variable @queue_test ghi
session_variable @queue_test
abc
session_variable @queue_test
def
session_variable @queue_test
ghi
session_variable @queue_test
system_variable @qs_ni_test ""
system_variable @qs_pf_test ""
system_variable @queue_test aaa
system_variable @queue_test bbb
system_variable @queue_test ccc
system_variable @queue_test ddd
system_variable @queue_test eee
session_variable !@queue_test @system
session_variable @queue_*
@queue_test aaa [+4]
session_variable @gteq_session_queue ccc
session_variable !@queue_test @system
session_variable @queue_*
@queue_test ccc [+2]
system_variable @queue_test *
aaa
bbb
ccc
ddd
eee
session_variable @queue_test *
ccc
ddd
eee
system_variable @queue_|
system_variable @queue_|test1 xxx
system_variable @queue_|test2|test3 xxx
system_variable @queue_|test1|test2|test3 yyy
system_variable @queue_|test1|test2|test3 zzz
system_variable @queue_*
@queue_test1 xxx [+2]
@queue_test2 xxx [+2]
@queue_test3 xxx [+2]
system_variable @queue_test1
xxx
system_variable @queue_test2
xxx
system_variable @queue_test3
xxx
system_variable @queue_test1 *
yyy
zzz
system_variable @queue_test2 *
yyy
zzz
system_variable @queue_test3 *
yyy
zzz
system_variable @qs_ni_test 2
system_variable @qs_pf_test 1
system_variable @queue_test aaa
system_variable @queue_test bbb
system_variable @queue_test ccc
system_variable ?@queue_test
1
system_variable ?@queue_test1
system_variable ?@queue_test_?
system_variable @queue_test1 aaa
system_variable @queue_test1 bbb
system_variable @queue_test1 ccc
system_variable @queue_test2 aaa
system_variable @queue_test2 bbb
system_variable @queue_test2 ccc
system_variable ?@queue_test
1
system_variable ?@queue_test1
1
system_variable ?@queue_test_?
system_variable @queue_test_ aaa
system_variable @queue_test_ bbb
system_variable @queue_test_ ccc
system_variable @queue_test_1 aaa
system_variable @queue_test_1 bbb
system_variable @queue_test_1 ccc
system_variable @queue_test_2 aaa
system_variable @queue_test_2 bbb
system_variable @queue_test_2 ccc
system_variable @queue_test_x aaa
system_variable @queue_test_x bbb
system_variable @queue_test_x ccc
system_variable @queue_test*
@queue_test bbb [+1]
@queue_test1 aaa [+2]
@queue_test2 aaa [+2]
@queue_test_ bbb [+1]
@queue_test_1 bbb [+1]
@queue_test_2 bbb [+1]
@queue_test_x aaa [+2]
system_variable ?@queue_test
1
system_variable ?@queue_test1
1
system_variable ?@queue_test_?
1
system_variable @qs_ni_test ""
system_variable @qs_pf_test ""
system_variable @queue_test ""
system_variable @queue_test1 ""
system_variable @queue_test2 ""
system_variable @queue_test_ ""
system_variable @queue_test_1 ""
system_variable @queue_test_2 ""
system_variable @queue_test_x ""
session_variable @deque "push_back aaa"
session_variable @deque "push_back bbb"
session_variable @deque "push_back ccc"
session_variable @deque
aaa
bbb
ccc
system_variable @queue_test @deque
system_variable @queue_test *
aaa
bbb
ccc
session_variable @deque
aaa
bbb
ccc
session_variable @search 000
session_variable @replace xxx|yyy|zzz
system_variable test_|xxx|yyy|zzz abc-000-def
system_variable test_*
test_xxx abc-xxx-def
test_yyy abc-yyy-def
test_zzz abc-zzz-def
session_variable @filter *xxx*
system_variable test_*
test_xxx abc-xxx-def
session_variable @filter *zzz*
system_variable test_*
test_zzz abc-zzz-def
system_variable test_|xxx|yyy|zzz abc-000-def
system_variable test_*
test_xxx abc-000-def
test_yyy abc-000-def
test_zzz abc-000-def
session_variable @search 000
session_variable @replace 111|222|333
system_variable test_|xxx|yyy|zzz abc-000-def
system_variable test_*
test_xxx abc-111-def
test_yyy abc-222-def
test_zzz abc-333-def
session_variable @filter *222*
system_variable test_*
test_yyy abc-222-def
session_variable @search 000
session_variable @replace 999
system_variable test_|xxx|yyy|zzz abc-000-def
system_variable test_*
test_xxx abc-999-def
test_yyy abc-999-def
test_zzz abc-999-def
system_variable test_xxx ""
system_variable test_yyy ""
system_variable test_zzz ""
system_variable @sys_var_prefix test
system_variable >test_a aaa
system_variable >test_b bbb
system_variable >test_c ccc
system_variable ?test_a
1
system_variable !test_a
system_variable ?test_x
system_variable !test_x
1
system_variable ?test_a|?test_b
1
system_variable ?test_a|?test_x
1
system_variable ?test_a&?test_b
1
system_variable ?test_a&?test_x
system_variable ?test_a&!test_x
1
system_variable !test_a|!test_b
system_variable !test_a|!test_x
1
system_variable !test_a&!test_x
system_variable *
test_a aaa
test_b bbb
test_c ccc
system_variable >
test_a aaa
test_b bbb
test_c ccc
system_variable <
system_variable test_a ddd
system_variable *
test_a ddd
test_b bbb
test_c ccc
system_variable >
test_a aaa
test_b bbb
test_c ccc
system_variable <
test_a aaa
system_variable test_b eee
system_variable *
test_a ddd
test_b eee
test_c ccc
system_variable >
test_a aaa
test_b bbb
test_c ccc
system_variable <
test_a aaa
test_b bbb
system_variable test_c fff
system_variable *
test_a ddd
test_b eee
test_c fff
system_variable >
test_a aaa
test_b bbb
test_c ccc
system_variable <
test_a aaa
test_b bbb
test_c ccc
system_variable <test_a
system_variable *
test_a aaa
test_b eee
test_c fff
system_variable >
test_a aaa
test_b bbb
test_c ccc
system_variable <
test_b bbb
test_c ccc
system_variable <*
system_variable *
test_a aaa
test_b bbb
test_c ccc
system_variable >
test_a aaa
test_b bbb
test_c ccc
system_variable <
system_variable test_a ""
system_variable test_b ""
system_variable test_c ""
system_variable *
system_variable >
test_a aaa
test_b bbb
test_c ccc
system_variable <
test_a aaa
test_b bbb
test_c ccc
system_variable >*
system_variable *
system_variable >
system_variable <
system_variable @sys_var_prefix ""
system_variable test_a aaa
system_variable "test a" aaa
system_variable test_b bbb
system_variable "test b" bbb
system_variable test_c ccc
system_variable "test c" ccc
system_variable test*
"test a" aaa
"test b" bbb
"test c" ccc
test_a aaa
test_b bbb
test_c ccc
system_variable "\"abc\"" abc
Error: invalid system variable name '"abc"'
system_variable xxx yyy ""
1
system_variable xxx
yyy
system_variable xxx zzz ""
0
system_variable xxx
yyy
system_variable xxx zzz yyy
1
system_variable xxx
zzz
system_variable xxx "" yyy
0
system_variable xxx
zzz
system_variable xxx "" zzz
1
system_variable xxx
system_variable xxx -has
0
system_variable xxx yyy
system_variable xxx -has
1
system_variable xxx
yyy
system_variable xxx ""
system_variable xxx -has
0
system_variable xxx
session_restrict abc "session_variable"
help *variable*

commands: *variable*
=========
session_variable|var [-p=<prefix>] [-s=<suffix>] [-keyed|-quoted|-sys_keyed] [-id=<session_id>|-num_found] <name_or_expr> [<[value]> [<[current]>]] (get/set a session variable or num matching sessions)
system_variable xxx
Error: command 'system_variable' is not currently permitted
session_variable xxx
session_restrict def ""
Error: incorrect restriction key value
system_variable xxx
Error: command 'system_variable' is not currently permitted
session_variable xxx
session_restrict abc "system_variable"
help *variable*

commands: *variable*
=========
system_variable|variable [-p=<prefix>] [-s=<suffix>] [-quoted] <name_or_expr> [-has|{<[value]> [<[current]>] [<retries>]}] (get/has/set a system variable)
system_variable xxx
session_variable xxx
Error: command 'session_variable' is not currently permitted
session_restrict abc ""
session_variable xxx
system_variable xxx
system_variable @secret_hash_xxx "1234567890"
system_variable @secret_hash_yyy "abcdefghijklmnopqrstuvwxyz"
system_variable @secret_hash_xxx
123456789...
system_variable @secret_hash_yyy
abcdefghi...
system_variable @secret_hash_*
@secret_hash_xxx 123456789...
@secret_hash_yyy abcdefghi...
system_variable test* ""
session_variable "[]" /tmp/test.tmp
session_variable test xxx
session_variable "[]test"
session_variable "[]test"
session_variable test ""
session_variable "[]test"
session_variable test1 "111"
session_variable test2 "222"
session_variable test3 "333"
session_variable "[]test?"
session_variable @queue_test aaa
session_variable @queue_test bbb
session_variable @queue_test ccc
session_variable "[]@queue_test" *
session_variable "[]"
1
session_variable "[]" ""
xxx
xxx
test1 111
test2 222
test3 333
aaa
bbb
ccc
session_variable "[]" */tmp/test.tmp
system_variable test yyy
system_variable "[]test"
system_variable "[]test"
session_variable test ""
session_variable "[]test"
system_variable test1 111
system_variable test2 222
system_variable test3 333
system_variable "[]test?***"
system_variable -p=[ -s=] "[]test?***"
system_variable -p=[ -s=] "[]testxxx?***"
system_variable @queue_test ddd
system_variable @queue_test eee
system_variable @queue_test fff
system_variable "[]@queue_test" *
xxx
xxx
test1 111
test2 222
test3 333
aaa
bbb
ccc
yyy
yyy
111
222
333
[111]
[222]
[333]
ddd
eee
fff
session_variable "[]" /tmp/test.tmp
session_variable @deque ""
session_variable @deque "push_back a a a"
session_variable @deque "push_back b b b"
session_variable @deque "push_back c c c"
session_variable "[]@deque"
session_variable -quoted "[]@deque"
session_variable -p=[ -s=] -quoted "[]@deque"
session_variable "[]" ""
a a a
b b b
c c c
"a a a"
"b b b"
"c c c"
"[a a a]"
"[b b b]"
"[c c c]"
session_variable "[]" /tmp/test.tmp
session_variable @set ""
session_variable @set "c c c"
session_variable @set "b b b"
session_variable @set "a a a"
session_variable "[]@set"
session_variable -quoted "[]@set"
session_variable -p=[ -s=] -quoted "[]@set"
a a a
b b b
c c c
"a a a"
"b b b"
"c c c"
"[a a a]"
"[b b b]"
"[c c c]"
