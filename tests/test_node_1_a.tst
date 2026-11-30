Initial basic check for node and 'ciyam.js'.
CIYAM [http://localhost:13031]
{"name":"*CIYAM*", "version":"0.0.0", "security":"(NONE)"}
{"data":"testing..."}
Create external system identity and 'admin' access with '$dummy_password'.
(created device - length is 15)

Connect using ADMIN with '$dummy_password'.
CIYAM [http://localhost:13031]
{"name":":CIYAM:", "version":"0.0.0", "security":"(NONE)"}
[adm]-2@admin
ciyam.username = admin
ciyam.is_admin = true
ciyam.is_locked = true
ciyam.lock_source => 2
{"message":"Session terminated."}

Employ master password as an unlock key.
{"response":"[okay]"}

Connect using ADMIN with '$dummy_password'.
CIYAM [http://localhost:13031]
{"name":"CIYAM", "version":"0.0.0", "security":"(NONE)"}
[adm]@admin
ciyam.username = admin
ciyam.is_admin = true
ciyam.is_locked = false
{"message":"Session terminated."}

Attempt restoring and updating the 'admin' password using incorrect entropy.
CIYAM [http://localhost:13031]
{"name":":CIYAM:", "version":"0.0.0", "security":"(NONE)"}
Error: System identity mismatch (incorrect mnemonics?).

Update 'admin' access password to '$test_password' and change identity to internal (after restore).
CIYAM [http://localhost:13031]
{"name":":CIYAM:", "version":"0.0.0", "security":"(NONE)"}
[adm]@admin
ciyam.username = admin
ciyam.is_admin = true
ciyam.is_locked = false
{"message":"Session terminated."}

Attempt to connect using 'dummy' with '$test_password'.
Error: This web session is not valid (or has expired).

Attempt to connect using 10101 with '$test_password'.
Error: This web session is not valid (or has expired).

Attempt to connect using 10201 with '$test_password'.
Error: This web session is not valid (or has expired).

Attempt to connect using 10301 with '$dummy_password'.
Error: This web session is not valid (or has expired).

Connect using 10301 with '$test_password'.
CIYAM [http://localhost:13031]
{"name":"CIYAM", "version":"0.0.0", "security":"(NONE)"}
[adm]@admin
ciyam.username = admin
ciyam.is_admin = true
ciyam.is_locked = false
{"message":"Session terminated."}

Attempt to update 'admin' access password to '$dummy_password' while not locked.
Error: System identity is not currently locked.

Connect using 10301 with '$test_password' (after restore).
CIYAM [http://localhost:13031]
{"name":":CIYAM:", "version":"0.0.0", "security":"(NONE)"}
[adm]-1@admin
ciyam.username = admin
ciyam.is_admin = true
ciyam.is_locked = true
ciyam.lock_source => 1
{"message":"Session terminated."}

Update 'admin' access password to '$dummy_password' (after restore).
CIYAM [http://localhost:13031]
{"name":":CIYAM:", "version":"0.0.0", "security":"(NONE)"}
[adm]@admin
ciyam.username = admin
ciyam.is_admin = true
ciyam.is_locked = false
{"message":"Session terminated."}

Attempt to connect using 10101 with '$dummy_password'.
Error: This web session is not valid (or has expired).

Attempt to connect using 10201 with '$dummy_password'.
Error: This web session is not valid (or has expired).

Attempt to connect using 10201 with '$test_password'.
Error: This web session is not valid (or has expired).

Connect using 10301 with '$dummy_password' and create an unlock key.
CIYAM [http://localhost:13031]
{"name":"CIYAM", "version":"0.0.0", "security":"(NONE)"}
[adm]@admin
ciyam.username = admin
ciyam.is_admin = true
ciyam.is_locked = false
{"message":"Session terminated."}

Employ the previously created unlock key (after restore).
{"response":"[okay]"}

Fetch the list of non-admin users.
[]

Create a user with access pin '11111' then list users.
[
  {
    "pin": "11111",
    "name": "_test-1"
  }
]

Attempt to create another user with access pin '11111' then list users.
Error: Access token '11111' has already been allocated.
[
  {
    "pin": "11111",
    "name": "_test-1"
  }
]

Attempt to create a user with invalid access pin '1111' then list users.
Error: Invalid nominated access token '1111' was provided.
[
  {
    "pin": "11111",
    "name": "_test-1"
  }
]

Connect using 11111 with '$dummy_password' and list users.
CIYAM [http://localhost:13031]
{"name":"CIYAM", "version":"0.0.0", "security":"(NONE)"}
[std]@test-1
ciyam.username = test-1
ciyam.is_admin = false
ciyam.is_locked = false
{"message":"Session terminated."}
[
  {
    "pin": "11111",
    "name": "test-1?"
  }
]

Attempt to connect using 11111 with '$test_password'.
Error: This web session is not valid (or has expired).

Update own password for 11111 from '$dummy_password' to '$test_password'.
{"response":"[okay]"}

Connect using 11111 with '$test_password'.
CIYAM [http://localhost:13031]
{"name":"CIYAM", "version":"0.0.0", "security":"(NONE)"}
[std]@test-1
ciyam.username = test-1
ciyam.is_admin = false
ciyam.is_locked = false
{"message":"Session terminated."}

Update password for 11111 to '$dummy_password' as admin.
{"response":"[okay]"}

Connect using 11111 with '$dummy_password'.
CIYAM [http://localhost:13031]
{"name":"CIYAM", "version":"0.0.0", "security":"(NONE)"}
[std]@test-1
ciyam.username = test-1
ciyam.is_admin = false
ciyam.is_locked = false
{"message":"Session terminated."}

Create a user with access pin '22222' then list users.
[
  {
    "pin": "11111",
    "name": "test-1?"
  },
  {
    "pin": "22222",
    "name": "_?test-2"
  }
]

Attempt to connect using 22222:test with '$test_password'.
Error: ?test-2

Connect using 22222:!test with '$test_password' (after suggestion).
CIYAM [http://localhost:13031]
{"name":"CIYAM", "version":"0.0.0", "security":"(NONE)"}
[std]@test
ciyam.username = test
ciyam.is_admin = false
ciyam.is_locked = false
{"message":"Session terminated."}

Attempt to update password for 11111 to '$test_password' as 22222.
{"error":"Users can only be maintained by the administrator."}

Create a user with access pin '33333' then list users.
[
  {
    "pin": "11111",
    "name": "test-1?"
  },
  {
    "pin": "22222",
    "name": "test?"
  },
  {
    "pin": "33333",
    "name": "_?test-3"
  }
]

Attempt to connect using 33333:test with '$test_password'.
Error: ?test-3

Attempt to connect using 33333:!test with '$test_password' (after suggestion).
Error: Username 'test' has already been taken.

Connect using 33333:!testing with '$test_password' and list users
CIYAM [http://localhost:13031]
{"name":"CIYAM", "version":"0.0.0", "security":"(NONE)"}
[std]@testing
ciyam.username = testing
ciyam.is_admin = false
ciyam.is_locked = false
{"message":"Session terminated."}
[
  {
    "pin": "33333",
    "name": "testing?"
  }
]

Attempt to connect using 33333 with '$dummy_password'.
Error: This web session is not valid (or has expired).

Delete user with access pin '11111' then list users.
{"response":"[okay]"}
[
  {
    "pin": "22222",
    "name": "test?"
  },
  {
    "pin": "33333",
    "name": "testing?"
  }
]

Attempt to delete user with access pin '11111' again then list users.
{"error":"Unknown user access '11111' for removal."}
[
  {
    "pin": "22222",
    "name": "test?"
  },
  {
    "pin": "33333",
    "name": "testing?"
  }
]

Attempt to connect using 11111 with '$dummy_password'.
Error: This web session is not valid (or has expired).

Create a secret token using 10301.

Force 'the <secret>' token to be for pin '12345'.

Connect using <secret>:test-x with '$test_password' then list users.
CIYAM [http://localhost:13031]
{"name":"CIYAM", "version":"0.0.0", "security":"(NONE)"}
[std]@test-x
ciyam.username = test-x
ciyam.is_admin = false
ciyam.is_locked = false
{"message":"Session terminated."}
[
  {
    "pin": "12345",
    "name": "test-x?"
  },
  {
    "pin": "22222",
    "name": "test?"
  },
  {
    "pin": "33333",
    "name": "testing?"
  }
]

Delete user with access pin '22222' then list users.
{"response":"[okay]"}
[
  {
    "pin": "12345",
    "name": "test-x?"
  },
  {
    "pin": "33333",
    "name": "testing?"
  }
]

Delete user with access pin '33333' then list users.
{"response":"[okay]"}
[
  {
    "pin": "12345",
    "name": "test-x?"
  }
]

Delete user with access pin '12345' then list users.
{"response":"[okay]"}
[]
