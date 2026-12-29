# Twin Suns Table

A free online table for playing **Star Wars: Unlimited** in the Twin Suns multiplayer format (2 to 4 players), with voice chat, plus a solo Playtester with AI-piloted opponents.

- **Play with friends:** create a table, send the link, and everyone joins in their browser. No accounts. The host's browser runs the table (peer-to-peer over WebRTC), so the host keeps their tab open.
- **Public lobby:** list a table as public, or press Quick match, to play with people you don't know. Online play is for ages 16 and up, and players accept the [disclaimer, house rules and privacy notice](https://valkerieswuts.github.io/twin-suns-table/#legal) first. There is no server: one player's browser at a time keeps the list, and another takes over when it leaves.
- **Voice chat:** join voice from the table's side panel. It has mute and shows who is talking.
- **Decks:** import from SWUDB (JSON or text export) under My Decks. Decks are saved in your browser.
- **Playtester:** goldfish a deck or play against 1 to 3 AI dummies (Easy, Normal or Hard).

Card data and images come from the official Star Wars: Unlimited card database. This is a fan project and isn't affiliated with Fantasy Flight Games or Lucasfilm.

The site is static (GitHub Pages). `peerjs.min.js` is PeerJS 1.5.4 (MIT), and it uses the free PeerJS cloud server for the connection handshake.
