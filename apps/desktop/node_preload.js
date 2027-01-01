// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: For the node's pages in the app's windows - all they may ask of the app, and nothing else (2026-12-20: a notification's
// click could not bring back a window hidden in the tray). "show" brings their window up; "ringing" says a call rings, in its words
// ("" once it stops); "user" says who is signed in, for the window's title ("" for no one); "change_node" opens the app's first page;
// "unread" says how many messages wait, for the tray's icon (2026-12-26);
// "starting" answers whether the app has just opened the node (2026-12-25), for the account last signed in to be signed in again.
// Asked from the top of a node's page only ("main.js" checks).

"use strict";

const { contextBridge, ipcRenderer } = require( "electron" );

contextBridge.exposeInMainWorld( "ciyam_app",
{
   user: function( name ) { ipcRenderer.send( "app_user", String( name || "" ) ); },
   show: function( ) { ipcRenderer.send( "app_show" ); },
   unread: function( count ) { ipcRenderer.send( "app_unread", Number( count ) || 0 ); },
   ringing: function( said ) { ipcRenderer.send( "app_ringing", String( said || "" ) ); },
   starting: function( ) { return ipcRenderer.invoke( "app_starting" ); },
   change_node: function( ) { ipcRenderer.send( "app_change_node" ); }
} );
