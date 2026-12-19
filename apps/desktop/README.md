# CIYAM desktop app

A node's own pages, unchanged, in a window of their own (Electron). The first time it is opened it asks for the node's address;
after that it opens the node's Home at once. Links to other sites open in the system's browser, and the node's pages may use the
camera, microphone, alerts, full screen and sharing the screen - nothing else, and nothing for any other site.

## Running it from here

Needs Node.js 22.12 or later.

    cd apps/desktop
    npm install
    npm start

Electron's own files are fetched the first time it starts. `npm start -- --node=<address>` opens that node without asking (and
keeps it); `--user-data-dir=<folder>` keeps the app's data there instead of its usual place.

**CIYAM > Change node...** goes back to the first page.

## Not yet

- Closing to the tray, and Quit signing out.
- The `.deb` - its build steps will be added here.
