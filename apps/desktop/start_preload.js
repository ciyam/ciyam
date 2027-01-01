// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

// NOTE: For the app's own first page only ("start.html") - the one thing it asks of the app. The node's pages have no preload.

"use strict";

const { contextBridge, ipcRenderer } = require( "electron" );

contextBridge.exposeInMainWorld( "desktop",
{
   choose_node: function( text ) { return ipcRenderer.invoke( "choose_node", String( text ) ); }
} );
