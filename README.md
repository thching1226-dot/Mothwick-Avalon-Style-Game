# Thornglass

A medieval party game of secret roles for 5 to 10 people. Everyone joins from their own phone, with no app to install.

Five stained-glass windows keep the dark out of a chapel. The Vigil needs three of them to hold. The Thorns, hidden among them, need three of them broken. Pick guards, vote, bluff, and work out who to trust. If the Vigil gets there, the Breaker has one last swing: name the Glazier and the Thorns steal the win.

![Phone screens from the game: the castle gate, the doors opening, a vote, its result, the votes written on parchment, a window that held and an ending](docs/screens.png)

The first page is a castle gatehouse at night. When you go in, the oak doors swing back, light comes out over the wet cobbles, and you walk under the portcullis and down a vaulted passage into it. It takes five seconds. Tap to skip it.

## Put it online

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/thching1226-dot/Mothwick-Avalon-Style-Game)

1. Press the button and sign in to Render. The free plan is enough.
2. Wait for the build to finish, then open the address Render gives you.
3. Start a room and let people scan the QR code. They can be anywhere.

On the free plan the game goes to sleep after 15 quiet minutes, so the first visit can take about a minute to load. Rooms live in memory, so a restart ends any game in progress.

## Use an iPad or laptop as the big screen

Open the game's address on an iPad, a laptop or anything else with a large screen, and press **Open the big screen**. It opens a room with a QR code for everyone to scan, and gives the screen a seat in the hall:

![The big screen just after a vote: people round a candlelit table under stained-glass windows, a gold edge round each name, and every vote so far written on a sheet of parchment](docs/big-screen.png)

- **Everyone at the table is a player.** Each time a person joins, someone walks in pushing a chair, sets it down, goes round it and takes their place. They chat, drink, look at whoever is talking, point at the people they pick, and turn over their votes: a raised hand to send the guard, and a shake of the head, a hand waved low or folded arms to hold it back. Everyone has their own way of doing it.
- **Five candles, five chances.** Each failed vote sends a draught through the hall and one candle goes out.
- **Five windows round the room.** The moon shines through the one being guarded tonight. If it holds, it blazes in its own colours behind the people sitting under it for the rest of the game. If it breaks, the glass falls into the hall, briars climb in, and so do bats and a cold wind that slips along the walls: people duck, shield their faces and swat at them, and it can happen again later.
- **The guard carry swords**, the lantern lights up whoever is being checked, and the Breaker has the hammer.

Names and what each person is doing float over their heads. A gold edge means that person's answer is in, and a shield means they are on the guard. Press **Votes** for every vote so far, written in ink on a sheet of parchment, which is always there on an iPad held upright. The screen also plays the films and the music, deals the cards, changes the roles, skips a wait, lets a bot stand in for a lost phone and calls the game off.

It never shows anyone's card, because the server never sends it one. How someone moves says nothing about their role.

Press **Plain view** for a simple page with the same facts. The screen switches to it by itself if the device can't draw the hall or is set to reduce motion.

**Every phone shows the same hall behind its page**, small and out of focus: the same people talking, voting and drinking at the same moment as on the big screen. The server tells each device how long the current moment has lasted, so they stay in step even if a phone sleeps or joins late. Phones set to reduce motion or save data get a still picture instead.

If someone has already started a room on their phone, open the same link on the big screen and press **Show room**. It shows the game straight away. To let it run the game too, the host turns on **Let the big screen run the game** on their phone.

## Play on your own Wi-Fi

On a Mac, double-click **Play on this Mac.command**. Otherwise:

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install
npm start
```

Open the "Phones on this Wi-Fi" address it prints. Everyone has to be on the same network. If phones can't connect, allow Node.js through your computer's firewall.

## Try it alone

Start a room and press **Add a bot** until you have five players. Bots only see what a person in their seat would see. To see the four endings without playing, press **Endings** on the first screen.

## Roles

| Role | Side | What they know |
| --- | --- | --- |
| Warden | Vigil | Nothing |
| The Glazier | Vigil | Who the Thorns are, except the Shroud |
| The Apprentice | Vigil | Who the Glazier is, or two names if the Forger is playing |
| Thorn | Thorns | The other Thorns, except the Splinter |
| The Breaker | Thorns | The same, and makes the final guess at the Glazier |
| The Forger | Thorns | The same, and looks like the Glazier to the Apprentice |
| The Shroud | Thorns | The same, and is hidden from the Glazier |
| The Splinter | Thorns | Nothing, and the other Thorns don't know them |

The host turns the extra roles on or off in the lobby. There are two optional extras as well:

- **The lantern.** One player starts with it. After the second, third and fourth windows, whoever holds it secretly checks whether one person is with the Vigil or the Thorns. Everyone sees who was checked, but only the holder sees the answer, and they're free to lie about it. The lantern then passes to the person who was checked. Nobody can be checked once they've held it. It's best with seven or more players.
- **Omens.** From the second window on, each night can bend one rule, like incense that hides who voted which way.

The full rules are in the game, under **Rules**.

## The four endings

| Ending | Who wins | How |
| --- | --- | --- |
| Dawn | Vigil | Three windows hold and the Glazier stays hidden |
| The hammer | Thorns | Three windows hold, but the Breaker finds the Glazier |
| The briars | Thorns | Three windows are broken |
| The last candle | Thorns | Every candle goes out before anyone agrees on a guard |

Each is a short 3D film of real physics:

- Glass is cut along the window's real panes. The pieces fall at 9.81 m/s², meet air resistance, bounce, slide and break again on the stone floor.
- The lead between the panes bends, stays bent and tears.
- Sunlight and moonlight project through whatever glass is left, onto the floor and through the dust.
- The briars are elastic rods: they grow towards open air, hang under their own weight, stiffen into wood and hook onto the wall. The roses open petal by petal from a bud.
- Candle flames lean with the draught. The smoke is a small fluid simulation.

On an iPad or laptop they are worked out live. That is more than many phones can manage smoothly, so a phone held upright plays the same scenes filmed beforehand at up to 60 pictures a second, with the sounds kept in step. It fetches each one ahead of time, and every phone fetches every way the night could go, so this gives nothing away. If a film won't play, the phone works the scene out itself. Phones set to reduce motion, or without 3D, get the final picture instead.

## Sound

There is a different piece of music for waiting, looking at your card, talking it over, voting, standing guard and the last blow, and one for each ending. The glass you hear landing is triggered by the glass you see landing.

**By default only one device plays the shared sound**, so ten phones at one table don't all play at once. That's the big screen if there is one, or else the host's phone. If you're playing from different places, the host can turn on **Play on everyone's phone** under **Settings**. Each player can also choose there what is behind the game on their phone: the hall, blurred, or a dark brick wall. Anyone can switch music or effects on or off for their own phone. Guarding and breaking a window make the same sound, so nobody can listen in.

## If something goes wrong mid-game

- **A phone locks or loses signal:** open the page again and it goes straight back to its seat.
- **Someone has to leave:** the host gets a button to let a bot play for them. They can take their seat back by reopening the page.

## How it's built

- `src/game.js` has the rules. It decides what each player is allowed to see.
- `src/rooms.js` handles rooms, seats and timers. `src/bots.js` has the bots.
- `server.js` serves the page and the live connection.
- `public/` is what runs on the phone and the big screen. There is no build step. `app.js` is the phone, `board.js` is the big screen, `motion.js` moves everything on the page, `physics.js` moves everything in the films, `gl.js` draws them, `films.js` stages the scenes, `clips.js` plays the filmed ones on phones, `gate.js` lets you in at the castle, `ink.js` cuts the quill strokes for the votes, `bats.js` flies the bats and `audio.js` plays the sound.
- `public/hall/` is the 3D hall. `hall.js` decides what everyone does, `people.js` moves them, `arrive.js` brings in someone new, `wind.js` carries the cold air in, `gfx.js` draws it for a big screen (each sculpture in the lightest version that looks no different from where you sit, made by `art/hall/lod.mjs`), and `veil.js` draws a light, blurred copy behind each phone's page (about 500 KB).
- `art/hall/` sculpts the hall. Every coat, sword and antler is a formula in C++, turned into triangles by `bake.py`, which also plants the hair and the fur. The ten faces are shaped by `heads.py` from MakeHuman's free human model, and come from ten parts of the world. The two commands are at the top of that file. `lite.py` makes the light copy for phones, and `check.py` goes through a rehearsed game (`rehearse.mjs`) looking for anything that passes through anything else.
- `art/` holds the Python scripts that paint the stained glass. You only need them to change the pictures: `pip install numpy scipy opencv-python`, then run `python art/roles.py`, `python art/chapel.py`, `python art/scene.py`. `art/parchment.py`, `art/seals.py` and `art/bricks.py` make the parchment, the wax seals and the brick wall.
- `art/gatehouse.py` draws the castle and films the walk in (it needs `g++` and `ffmpeg`, and about an hour for both films). The commands are at the top of the file.
- `art/films.py` films the scenes for phones into `public/film/`. Run it again after changing `films.js`, `gl.js` or `physics.js`, and add one to `TAKE` in `clips.js` (needs `ffmpeg` and `pip install playwright`).
- `sound/` holds the score and the effects. `music.py` is every note of the music, `players.py` is who plays it (recordings of real instruments), and `synth.py` makes the glass, wind and effects from scratch. Run `python sound/music.py` and `python sound/effects.py` (needs `ffmpeg`, `fluidsynth`, `fluid-soundfont-gm` and `pyfluidsynth`).

Roles stay on the server. Each phone is sent only its own card, so nobody can cheat by looking at the page's code.

Run the tests with `npm test`. They include checks of the physics against known answers, like free fall, terminal speed and energy never increasing, and that nothing shakes when it should be still. In the hall, they check that cups are held and not worn, that people drink by bending the elbow, that no shoulder, elbow or wrist goes further than a real one can, that a foot on the floor stays where it was put, that no hand goes into the table or another arm, and that two devices show the same scene.

## Credits

The music was written for the game. Its lute, strings, choir, recorder, organ, bells and drums are played from the Fluid (R3) General MIDI sound set, copyright © 2000–2002, 2008 Frank Wen, released under the MIT licence.

Fonts are [Grenze Gotisch](https://fonts.google.com/specimen/Grenze+Gotisch), [Alegreya Sans](https://fonts.google.com/specimen/Alegreya+Sans) and [Meddon](https://fonts.google.com/specimen/Meddon), all under the SIL Open Font License (texts in `public/fonts`). The ten faces start from the human model and face targets of [MakeHuman](https://github.com/makehumancommunity/makehuman), released under CC0. All other artwork, music and sound effects were made for this game. QR codes are drawn by [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), MIT licence.
