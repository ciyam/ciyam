// Copyright (c) 2026 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: For the node's pages in the app's windows - all they may ask of the app, and nothing else (2026-12-20: a notification's
// click could not bring back a window hidden in the tray). "show" brings their window up; "ringing" says a call rings, in its words
// ("" once it stops); "change_node" opens the app's first page. Asked from the top of a node's page only ("main.js" checks).

"use strict";

const { contextBridge, ipcRenderer } = require( "electron" );

contextBridge.exposeInMainWorld( "ciyam_app",
{
   show: function( ) { ipcRenderer.send( "app_show" ); },
   ringing: function( said ) { ipcRenderer.send( "app_ringing", String( said || "" ) ); },
   change_node: function( ) { ipcRenderer.send( "app_change_node" ); }
} );
