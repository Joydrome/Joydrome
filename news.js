"use strict";
/* What changed in each version, and updating. The program looks for updates by
   itself (update.go); this asks the player, shows how far it is, and reloads
   the window into the new version. */

const NEWS = [
  { v: "5.24", date: "December 29, 2026", title: "GRAVE TENANT", items: [
    ["new", "GRAVE TENANT, a new Joydrome Original. A dark fighting adventure about a nameless thing that lives in the dead, in a house where everybody owes rent."],
    ["new", "Six bodies to live in, eight weapons with two arts each, and thirty kinds of enemies and bosses with blows of their own. Four lands with a main boss each, and the Landlord at the top of the stairs."],
    ["new", "Step out of your body in the middle of a blow and leave it standing as a trap. Slam back into it, or move into an enemy who has just died and fight with their weapon."],
    ["new", "Up to four on one screen or online, everybody with their own tenant. With a controller, keyboard and mouse, or touch."],
  ] },
  { v: "5.23", date: "December 29, 2026", title: "The wardrobe", items: [
    ["new", "ASHEN MERIDIAN: looks lie over your armor now. Your gear always shows the armor you really wear, and a look can be locked so it stays when you change armor."],
    ["new", "ASHEN MERIDIAN: color and paint belong to one look alone. Every look remembers its own."],
    ["new", "ASHEN MERIDIAN: sixteen looks that no armor has. Some cost glass or medals, some come with your level, and some have to be earned. One is only for those who have stood on the stone as champion."],
    ["new", "ASHEN MERIDIAN: whoever signs in at a second controller plays with their own characters, and keeps what they earn."],
    ["better", "ASHEN MERIDIAN: menus are easier with a controller, the buttons are shown while you play, nobody shoots in the Lamphouse, and power goes up to 350."],
    ["better", "PALEWICK: the names of the players stand over their heads. Another controller joins with Start."],
    ["fixed", "One controller no longer plays for two."],
  ] },
  { v: "5.22", date: "December 29, 2026", title: "Two crates a day", items: [
    ["new", "ASHEN MERIDIAN: two daily missions, and a crate for each. The Dawn crate and the Dusk crate stand in the Lamphouse. New missions come every day, as strong as you are, with a twist of their own."],
    ["new", "ASHEN MERIDIAN: four sets of armor, eight weapons and four paints that are only in the daily crates."],
    ["new", "ASHEN MERIDIAN: every piece of armor now does something of its own, such as more loot, more glass, faster health or faster grenades. Armor you already have got its own too."],
    ["new", "ASHEN MERIDIAN: Builds. See what your armor adds up to, look for pieces that fit, and save up to four builds for each character."],
    ["better", "ASHEN MERIDIAN: a clean, sharp picture without grain, and a smoother game. Enemies are made ready while the mission loads, so nothing halts when they appear."],
    ["fixed", "ASHEN MERIDIAN: sound that stopped after a call, a pause or a change of headphones comes back by itself."],
  ] },
  { v: "5.21", date: "December 29, 2026", title: "The second book", items: [
    ["new", "ASHEN MERIDIAN: three characters. Each has a class, level, gear, glass, missions and talents of its own. Your hero from before is already in the first place, with everything it had."],
    ["new", "ASHEN MERIDIAN: sixteen new sets of armor from eight factions, each with its own shape, its own lights and a bonus for wearing three or five pieces."],
    ["new", "ASHEN MERIDIAN: six new story missions and four new strikes, in a greenhouse, a clockwork and a sea without water."],
    ["new", "ASHEN MERIDIAN: fifteen new enemies in three new factions, ten new bosses, five new maps for matches in the Yard and two new places for the Long Night."],
    ["better", "ASHEN MERIDIAN: skill points are harder to earn, there are eighteen talents for each class instead of twelve, and what a character learns it keeps. Levels go up to 50. Nobody loses a level or a talent."],
  ] },
  { v: "5.20", date: "December 29, 2026", title: "The Lamphouse is open", items: [
    ["new", "ASHEN MERIDIAN: everybody in the Lamphouse sees up to seven other players there, with their name and level, friends or not."],
    ["new", "ASHEN MERIDIAN: walk up to somebody to see their level, stats, weapons and armor, add them as a friend, or invite them to a mission or the Yard."],
    ["new", "ASHEN MERIDIAN: trade weapons, armor, spray cans and paint buckets. Things change hands only when both of you agree to the same trade."],
    ["new", "ASHEN MERIDIAN: the strongest player of all stands as a statue in the middle of the Lamphouse. It is looked at anew every day, and a new champion is announced for everybody to hear."],
    ["better", "You choose: Settings in ASHEN MERIDIAN has a switch for seeing other players in the Lamphouse, and one for being the champion."],
    ["fixed", "ASHEN MERIDIAN: Ida and the other people of the Lamphouse stand on the terrace again."],
  ] },
  { v: "5.19", date: "December 29, 2026", title: "Better together", items: [
    ["new", "PALEWICK plays online between every device: Windows, browsers, phones, tablets and the iPhone app, up to four people in one world."],
    ["new", "The iPhone app has friends: add them by username, see who is online, and invite each other into a game. Friends on a computer show up there too."],
    ["better", "ASHEN MERIDIAN: other players and enemies move smoothly online, also on a shaky connection. Nobody bounces up and down any more."],
    ["better", "ASHEN MERIDIAN: invite your friends right from its Players page."],
    ["better", "PALEWICK runs by itself now, without a console engine, so it starts faster and asks less of a phone. It goes on from the last save in the game. Save states from before stay behind."],
  ] },
  { v: "5.18", date: "December 28, 2026", title: "Your keys", items: [
    ["new", "Play and use all of Joydrome with a keyboard, on Windows and on a Mac: every menu, every console and every Original."],
    ["new", "Settings has a page called Keyboard and mouse. Change every key, give each console keys of its own, and let the mouse move the right stick."],
    ["new", "ASHEN MERIDIAN: change every key and mouse button in its menu, under Game."],
    ["better", "Games are always wide on phones and tablets, however you hold them and even with rotation locked. A phone used as a controller is wide too."],
    ["better", "New usual keys for consoles: W A S D is the left stick, the arrows are the D-pad, and K L J I are the four buttons. X C Z V work for those as well."],
  ] },
  { v: "5.17", date: "December 28, 2026", title: "Dressed for it", items: [
    ["new", "ASHEN MERIDIAN: Gear, Look and Paint show you on a plain backdrop. Drag to turn yourself around: only you turn, not the world, and nobody else sees it."],
    ["new", "ASHEN MERIDIAN: the quartermaster sells weapons and armour in a shop of his own. What he has follows how strong you are, so weak pieces catch up."],
    ["new", "ASHEN MERIDIAN: painting takes two touches. Pick a paint, then touch what it should go on. If you have no can, it buys one."],
    ["better", "ASHEN MERIDIAN: menus are sorted into Missions, Character, Shops, Players and Game, each with its own pages."],
    ["better", "ASHEN MERIDIAN: people hold every gun naturally. A pistol hangs beside the leg, or both arms stretch out to aim."],
    ["fixed", "ASHEN MERIDIAN: armour plates sit on the outside of arms and legs, where they belong."],
  ] },
  { v: "5.16", date: "December 28, 2026", title: "See what you wear", items: [
    ["new", "ASHEN MERIDIAN: Gear shows you in the middle of everything you have on, with your inventory beside it. Put something on and you see it right away."],
    ["better", "ASHEN MERIDIAN: titles and previews stay in place in every menu. Only the lists move, each on its own side."],
    ["better", "ASHEN MERIDIAN: Josse and the Marshal stand next to what they sell, and nothing is bought until you press Buy."],
    ["better", "ASHEN MERIDIAN: Look is sorted into pages, so shapes, colours, paint and the rest are one tap away."],
    ["fixed", "Phones: menus fit again after you turn the phone, and nothing hides behind the camera."],
    ["fixed", "ASHEN MERIDIAN: you can see through every sight, and enemies no longer walk through walls and closed doors."],
  ] },
  { v: "5.15", date: "December 28, 2026", title: "The Citadel", items: [
    ["new", "ASHEN MERIDIAN: the Lamphouse is now a citadel above the clouds, with towers, ships that come and go, and planets in the sky. Every shopkeeper stands behind their own counter and looks at you."],
    ["new", "ASHEN MERIDIAN: spray cans and paint buckets. A can paints one weapon or piece of armour, a bucket paints everything you have on. There are 18 paints, and some of them move or glow."],
    ["new", "ASHEN MERIDIAN: matches in the Yard pay medals. Spend them at the Yard's box on red and gold weapons and armour that are stronger than anything else."],
    ["new", "ASHEN MERIDIAN: every weapon has a build of its own, and you see a picture of it before you buy or wear it."],
    ["new", "ASHEN MERIDIAN: you see yourself from behind while your super lasts, with the hammer, spear or star in your hands."],
    ["better", "ASHEN MERIDIAN: spoken lines are one or two wide lines that never cover anything. Missions are tidied up, with real computers to use."],
    ["better", "Phones and tablets: menus follow your finger, and previews, clips and windows close with a tap. No more talk of keys you don't have."],
    ["fixed", "ASHEN MERIDIAN: the stick on the screen stays where you put your thumb."],
  ] },
  { v: "5.14", date: "December 28, 2026", title: "Know where to go", items: [
    ["new", "ASHEN MERIDIAN: a compass at the top shows where to go, your friends and enemies nearby."],
    ["fixed", "ASHEN MERIDIAN: the marker stands on the exact spot and stays there while you look around."],
    ["new", "Move, resize, hide and fade the buttons on the screen, for every console and for ASHEN MERIDIAN. Phones and tablets remember one layout for upright and one for sideways."],
    ["better", "ASHEN MERIDIAN on phones and tablets: a sharper picture, fewer buttons, and nothing lies on top of anything else, on any screen size."],
    ["better", "Phones and tablets now help you install Joydrome as an app, so it plays on the whole screen without the browser."],
  ] },
  { v: "5.13", date: "December 27, 2026", title: "Phones, tablets and Macs", items: [
    ["new", "Joydrome on iPhone, iPad, Android and Mac. Open joydrome.github.io/Joydrome there and put it on the Home Screen or in the Dock. PS1, PSP, DS, Nintendo, Sega, Atari and both Originals play there, also without a connection."],
    ["new", "Buttons on the screen for every console, and for ASHEN MERIDIAN. They leave when a controller is connected and come back when it goes."],
    ["new", "Phones, tablets, Macs and Windows computers play ASHEN MERIDIAN and PALEWICK online together."],
    ["better", "ASHEN MERIDIAN: real hands and arms that hold every gun properly, for you and for everybody who sees you. Choose the skin in Look."],
    ["better", "ASHEN MERIDIAN: enemies in a match no longer carry a name, so nobody gives themselves away behind a wall. Your own team always does."],
  ] },
  { v: "5.12", date: "December 27, 2026", title: "ASHEN MERIDIAN", items: [
    ["new", "ASHEN MERIDIAN, a new Joydrome Original. A sci-fi shooter about a world lit by twelve mirrors, and what woke up when they went dark."],
    ["new", "Eight story missions, three strikes, the endless Long Night and three kinds of matches against other players, online, on one screen for up to four, or both at once."],
    ["new", "Three classes, 12 kinds of guns with rolled traits, six armour sets to mix and colour, talents, levels, orders, eight large enemies and a walking machine."],
    ["better", "Play online now asks what you want to find in games that offer more than one kind."],
  ] },
  { v: "5.11", date: "December 27, 2026", title: "PALEWICK goes online", items: [
    ["new", "Play PALEWICK with people on other computers. Quick match, a room with a code, or invite friends while you play. Everyone gets the whole screen."],
    ["better", "Real photographs of every console, and new covers."],
    ["fixed", "Long conversations in PALEWICK come in pages and never cover the choices below them."],
    ["better", "If you continue a saved game alone, the others can come back in with Start."],
  ] },
  { v: "5.10", date: "December 27, 2026", title: "PALEWICK", items: [
    ["new", "Joydrome Originals: a place for games made for Joydrome, left of the PlayStation. They are built in, and new ones arrive with updates."],
    ["new", "The first one is PALEWICK, a survival game that really runs on a PlayStation. Search farms, towns and a dead city, fight or hide from the infected and bandits, and follow the light."],
    ["new", "Ten survivors to choose and dress, 24 skills, things to make, camps with traders and jobs, wild animals, four bosses, a story with two endings and an endless mode."],
    ["new", "Up to four players on one screen. It splits when you part, and friends can join at any time with Start."],
  ] },
  { v: "5.9", date: "December 27, 2026", title: "3DS and PS Vita", items: [
    ["new", "Nintendo 3DS. Both screens, touch, sharper pictures and save states. Plays .3ds, .cci, .cxi, .cia and .3dsx files, as long as they are decrypted."],
    ["new", "PS Vita. Joydrome gets the console's software from Sony by itself. Plays VPK files, game folders and packages with their license. The engine is still experimental, so some games do not run yet."],
    ["new", "Touch with the mouse, or with the right stick and R3. On the Vita, hold R2 while you do it, and L2 for the pad on the back."],
    ["new", "Both have a menu style, music and sounds of their own."],
  ] },
  { v: "5.8.2", date: "December 26, 2026", title: "Times and controllers", items: [
    ["fixed", "Last played counts from when you stopped playing, and the time keeps up by itself."],
    ["fixed", "Only the controller you are really using is announced and counted."],
    ["better", "The first screen shows just the last game you played."],
  ] },
  { v: "5.8.1", date: "December 26, 2026", title: "Windows that fit", items: [
    ["fixed", "The update window and every other window stay inside the screen. Long ones scroll, and their buttons stay in view."],
  ] },
  { v: "5.8", date: "December 26, 2026", title: "Parties, pictures and a full screen", items: [
    ["new", "Parties. Up to eight people talk with each other, whether they are playing, browsing or doing nothing. Friends can join by themselves."],
    ["new", "Notifications. Messages, invitations and friend requests show up while you play, wait at the bell, and can appear in Windows too."],
    ["new", "Your own profile picture, next to your name everywhere friends see you."],
    ["new", "Find friends by their PlayStation name or gamertag, if they let themselves be found, and see their picture first."],
    ["new", "Quality presets from Low to Ultra. Joydrome picks one for your computer, and you can change it for everything or per console."],
    ["new", "Numbers on the screen: frames per second, slow moments and more. Settings > Picture and sound, or F7."],
    ["new", "Less delay between button and picture on NES, SNES, Master System and Genesis."],
    ["new", "Real accounts: sign in with Microsoft for your gamertag and picture, and get your PlayStation name through Discord. Each appears once it is switched on for Joydrome."],
    ["new", "Forgot your password? A recovery email can bring you back, once it is switched on for Joydrome."],
    ["better", "Games fill the whole screen on every console. No more glow around the edges. Black bars a game draws itself can be removed under Picture and sound."],
    ["better", "High picture quality costs much less: the graphics card shrinks each picture to your screen first."],
    ["fixed", "The Look page could stop opening after you had been on other settings pages."],
    ["fixed", "PS3 online looked like a PlayStation sign-in. It is a separate fan network, and the page says so now. It also stops you if you type your PlayStation email there."],
  ] },
  { v: "5.7", date: "December 26, 2026", title: "The big one", items: [
    ["new", "Quick Resume. Pick a game and you are back in the exact moment you left it, even if you just closed the window. Switch between games from the pause menu."],
    ["new", "Rewind. Hold Select + L1, or Backspace, to go back in time. For consoles up to the PS1."],
    ["new", "Clips and screenshots. Select + Square keeps the last 30 seconds, Select + Triangle takes a picture. They have their own section, and you can send them to friends."],
    ["new", "Challenges. Send friends the exact moment you are in and see who does it best."],
    ["new", "Messages, quick phrases and voice chat with friends, also while you play."],
    ["new", "Your phone can be a controller. Scan a code and play, up to four phones."],
    ["new", "Party night. Quick rounds from different games with one score for everyone, under Friends."],
    ["new", "RetroAchievements. Sign in with your free account from their site and earn real achievements in older games."],
    ["new", "Favorites, collections, sorting and search, in the Games section. Or press / on the keyboard."],
    ["new", "Art around older games in place of the black bars: old television, handheld, arcade cabinet and more. Choose it under Picture and sound, or per console under Look."],
    ["new", "Menu music with a tune for every menu style, and sound packs."],
    ["new", "Showcase. Leave Joydrome alone for five minutes and it plays your clips, like a machine in an arcade."],
    ["new", "Cheat codes for each game, for playing by yourself."],
    ["better", "Fast forward has a shortcut too: Select + R1, or Tab. All shortcuts are in Settings > While you play."],
  ] },
  { v: "5.6.1", date: "December 26, 2026", title: "Updates from GitHub", items: [
    ["new", "Joydrome knows its own page on GitHub now. New versions arrive by themselves, with nothing to paste or set up."],
    ["better", "An update only downloads the files that changed, so most are much smaller."],
  ] },
  { v: "5.6", date: "December 26, 2026", title: "PlayDeck is now Joydrome", items: [
    ["new", "A new name and a new logo. Everything else is as you left it: games, saves, account, friends and settings all came along."],
    ["better", "Friends who still have PlayDeck can go on playing with you until they update."],
  ] },
  { v: "5.5.1", date: "December 26, 2026", title: "Finding console files", items: [
    ["fixed", "Find it for me now searches every drive on the computer, also inside zips, and shows how far it is. Before, it only looked in a few folders and gave up after 20 seconds."],
    ["new", "When a game is missing a console file, Joydrome starts looking for it by itself."],
    ["better", "Get it from Sony goes on where it stopped if the connection drops, and puts the file in place by itself."],
    ["better", "Console files are kept in one bios folder, with a folder for each console. Files you put there yourself are used too."],
    ["better", "It tells you when a file is only half downloaded, instead of just not finding it."],
    ["fixed", "Browsing opens the right Desktop and Documents when OneDrive has moved them."],
  ] },
  { v: "5.5", date: "December 26, 2026", title: "A real app", items: [
    ["new", "Updates arrive inside Joydrome. It tells you when a new version is ready, installs it and comes back by itself."],
    ["new", "A proper installer. Joydrome is in the Start menu and Windows search, on your desktop, and can be removed under Installed apps."],
    ["new", "This page, with everything that changed in every version."],
    ["new", "Turn on a controller during a game: the game pauses and asks who is playing."],
    ["new", "Everyone who signs in gets a profile on this computer. One that has not been used for a while asks for its password again. You choose how long that is, or lock it right away."],
    ["better", "The copy for friends is one setup file."],
  ] },
  { v: "5.4", date: "December 26, 2026", title: "PlayStation and Xbox online", items: [
    ["new", "Play PS3 games online over RPCN, with sign-up and friends inside Joydrome."],
    ["new", "Pick a gamertag for Xbox 360 games, which find other players by themselves."],
    ["new", "System link rooms for original Xbox games, with friends anywhere."],
    ["new", "Show your real PlayStation name and gamertag on your profile."],
  ] },
  { v: "5.3", title: "Ten more consoles", items: [
    ["new", "NES, Super Nintendo, Game Boy, Game Boy Color, Game Boy Advance, Master System, Game Gear, Genesis, Atari 2600 and Atari 7800, each with its own look."],
    ["better", "L1 and R1 jump to the next maker on the first screen."],
    ["fixed", "A crash when a cartridge engine closed."],
  ] },
  { v: "5.2", title: "One controller, one player", items: [
    ["fixed", "One controller no longer shows up as two players when a helper such as DS4Windows or Steam copies it."],
    ["new", "Players lists controllers that are connected but not counted."],
  ] },
  { v: "5.1", title: "Everything shows up at once", items: [
    ["fixed", "A game you add appears in its console's section right away."],
    ["fixed", "The screen no longer flashes when something updates."],
    ["better", "Signing in shows your level and achievements first."],
    ["better", "Select jumps to Play, Split screen and Game menu."],
  ] },
  { v: "5.0", title: "Every console in one window", items: [
    ["new", "PS2, PS3, Xbox and Xbox 360 games run inside the Joydrome window."],
    ["new", "A second controller can play as a guest or sign in, with its own saves."],
    ["better", "The controller reaches every button."],
  ] },
  { v: "4", title: "Before 5.0", items: [
    ["new", "Accounts made inside Joydrome, with unique usernames and saves that follow you."],
    ["new", "Split screen for up to four, link play, and looks that match each console."],
    ["new", "Friends, levels, achievements, wallpapers and effects."],
  ] },
];
const KINDS = { new: "New", better: "Better", fixed: "Fixed" };
const newsList = (list) => list.map((n, i) => h("article", { class: "news", "data-key": "news-" + n.v }, h("h4", {}, n.v === "4" ? n.title : `${n.v}: ${n.title}`), n.date && h("p", { class: "note" }, n.date),
  h("ul", {}, n.items.map(([k, t]) => h("li", {}, h("b", { class: "kind " + k }, KINDS[k]), h("span", {}, t))))));
// A fourth number marks a small fix. It is only for the updater, so nobody sees it.
const shortV = (v) => String(v).split(".").slice(0, 3).join(".").replace(/^(\d+\.\d+)\.0$/, "$1");
const fixNo = (v) => { const n = String(v).split(".")[3]; return n ? `, small update ${n}` : ""; };
const smallFix = (v) => verNum(v) === verNum(U ? U.version : S.version);
const verNum = (v) => { const [a, b, c] = String(v).split(".").map(Number); return a * 1e6 + (b || 0) * 1e3 + (c || 0); };

let U = null, upLater = "", upNow = false, upFail = 0; // what update.go knows, and whether one is being installed
const upReady = () => !!(U && U.found && U.found.state === "ready");
const upName = (v) => (smallFix(v) ? "A small update" : `Joydrome ${shortV(v)}`);
const repaintNews = () => { if (page === "news" && layers.length) layers.at(-1).render(); };
async function lookUpdate() {
  if (WEB) return;
  try { U = await api("/api/update"); } catch { return; }
  drawUpdate(); repaintNews(); offerUpdate();
}
function drawUpdate() { const chip = $("#newChip"); chip.hidden = !upReady() || upNow; chip.textContent = "Update now"; chip.title = upReady() ? upName(U.found.version) + " is ready" : ""; }
// What an update would interrupt right now, in words, or nothing.
function upBusyWith() {
  if (mode !== "browse" || S.running) return "you finish your game";
  if (crew.on || crew.asking) return "you leave your party";
  if (voice.calls.size || voice.asking.size) return "your call ends";
  if (linkOn || busy || ps3Busy) return "you have signed in";
  const top = layers.at(-1); if (top && (top.locked || top.step)) return "you are done here";
  return "";
}
function offerUpdate() {
  if (upNow || !upReady() || !prefsLoaded || !$("#splash").hidden || upBusyWith()) return;
  const f = U.found, calm = Date.now() - lastInput, atPage = page === "news" && layers.length === 1; // reading about updates is no reason to wait
  if (U.auto) { // by itself, also with a menu open, once nobody has touched anything for a moment
    if (Date.now() - upFail < 1800000 || calm < (atPage || !layers.length ? 3000 : 20000) || [...document.querySelectorAll(".layer input[type=text], .layer input[data-secret]")].some((x) => x === document.activeElement)) return;
    return runUpdate(true);
  }
  if (upLater === f.version || layers.length || calm < 3000) return; // never under a thumb that is pressing buttons
  upLater = f.version; openUpdate();
}
// Asked again when a game ends or a menu closes, so it never gets in the way.
setInterval(offerUpdate, 1000);
// Coming back to the window, or to the menu after a game, looks right away.
let lookedUp = 0;
function lookSoon() { if (WEB || mode !== "browse" || Date.now() - lookedUp < 60000) return; lookedUp = Date.now(); api("/api/update/check", {}).then(() => lookUpdate(), () => {}); }
window.addEventListener("focus", lookSoon); document.addEventListener("visibilitychange", () => { if (!document.hidden) lookSoon(); });
function notesOf(text) { // the notes on the release page, as plain lines
  return String(text || "").split("\n").map((l) => clean(l.replace(/^\s*(#+|[-*])\s*/, "").replace(/[*_`]/g, ""))).filter(Boolean);
}
function openUpdate() {
  if (!upReady()) return toast("There is no update waiting");
  const f = U.found, lines = notesOf(f.notes);
  openLayer((layer) => h("div", { class: "panel small held" }, h("section", {}, h("h3", {}, `${upName(f.version)} is ready`),
    h("p", { class: "note" }, "It takes about a minute, and Joydrome comes back by itself. Your games and saves stay as they are."),
    lines.length > 0 && h("div", { class: "newsbox" }, h("ul", { class: "steps" }, lines.map((l) => h("li", {}, l)))),
    h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: "main", "data-first": true, "data-key": "up-go", onclick: () => { layer.close(); runUpdate(); } }, "Update now"),
      h("button", { "data-key": "up-later", onclick: () => { layer.close(); toast("Press Update now at the top left when you are ready"); } }, "Later")))));
}
// Every way to update ends up here: the window that asks, the button at the top,
// the settings page, and updates that install by themselves.
async function runUpdate(alone) {
  if (upNow) return;
  const wait = upBusyWith(); if (wait) return toast(`The update waits until ${wait}`, true);
  upNow = true; drawUpdate();
  let text = "Getting the update ready", part = 0, bad = "";
  const layer = openLayer(() => h("div", { class: "panel small" }, h("section", {}, h("h3", {}, bad ? "The update did not go through" : "Updating Joydrome"), h("p", { class: "note" }, bad || text + "."),
    bad ? h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: "main", "data-first": true, "data-key": "up-again", onclick: () => { layer.locked = false; layer.close(); runUpdate(); } }, "Try again"), h("button", { "data-key": "up-stop", onclick: () => { layer.locked = false; layer.close(); } }, "Not now"))
      : [h("div", { class: "bar" }, h("i", { style: `width:${Math.round(part * 100)}%` })), h("p", { class: "note", style: "margin-top:12px" }, "Leave this window open. Joydrome comes back by itself.")])));
  layer.locked = true;
  const paint = () => { if (layers.includes(layer)) layer.render(); };
  const timer = setInterval(async () => { try { const u = await api("/api/update"); if (u.step) { text = u.step; part = u.part; paint(); } } catch { /* restarting */ } }, 500);
  let done = null;
  for (let go = 0; go < 2 && !done; go++) { // what was found may be gone by now: look once more before giving up
    try {
      if (go || !upReady()) { text = "Looking for the update again"; paint(); U = await api("/api/update/check", {}); }
      if (!upReady()) throw new Error(U.why || "There is no update waiting any more. You may have it already.");
      await api("/api/prefs", prefs); done = await api("/api/update/go", {});
    } catch (e) { bad = go ? e.message : ""; }
  }
  clearInterval(timer);
  if (!done) { upNow = false; upFail = Date.now(); layer.locked = false; lookUpdate(); if (alone) { layer.close(true); toast(bad, true); focusGame(); return; } paint(); const f = $("[data-key=up-again]", layer.el); if (f) f.focus(); return; }
  text = "Starting the new version"; part = 1; paint();
  events.close(); if (document.fullscreenElement) try { sessionStorage.setItem("full", "1"); } catch { /* a window then */ }
  for (let i = 0; i < 240; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try { const t = await (await fetch("/api/ping", { cache: "no-store" })).text(); if (t === "joydrome " + done.version || (t.startsWith("joydrome ") && t !== "joydrome " + U.version)) { location.reload(); return; } } catch { /* not yet */ }
  }
  text = "The new version is installed, but did not come back by itself. Close this window and open Joydrome again"; layer.locked = false; paint();
}

// The first start after an update shows what is new.
async function startNews() {
  const was = prefs.newsSeen || "";
  if (was !== S.version) {
    setPref("newsSeen", S.version);
    if (was && verNum(was) === verNum(S.version)) toast("Joydrome is up to date now");
    const fresh = NEWS.filter((n) => n.v !== "4" && was && verNum(n.v) > verNum(was)), show_ = was ? fresh : !WEB && (S.games.length || A) ? NEWS.slice(0, 1) : [];
    if (show_.length && !layers.length && mode === "browse") openLayer((layer) => h("div", { class: "panel small held" }, h("section", {}, h("h3", {}, `Welcome to Joydrome ${shortV(S.version)}`), h("div", { class: "newsbox" }, newsList(show_)),
      h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: "main", "data-first": true, "data-key": "nw-ok", onclick: () => layer.close() }, "Start playing"), h("button", { "data-key": "nw-all", onclick: () => { layer.close(); openSettings("news"); } }, "All versions")))));
  }
  lookUpdate();
  lookSoon(); // the program may have been running all along, with only the window closed
}

let upBusy = false;
// The browser version: a page on the Home Screen can stay open for days, so it looks again whenever somebody comes back.
async function freshStart() { await api("/api/prefs", prefs); await JOY.quiet(); location.reload(); }
if (WEB) {
  let last = Date.now(); const idle = () => mode === "browse" && !layers.length && !upBusyWith() && !typingIn() && Date.now() - lastInput > 4000;
  const look = () => { if (document.hidden || Date.now() - last < 60000) return; last = Date.now(); JOY.look().catch(() => {}); };
  document.addEventListener("visibilitychange", look); setInterval(() => { if (Date.now() - last > 1800000) look(); if (!document.hidden && JOY.fresh && JOY.fresh() && idle()) freshStart(); }, 2000);
}

function newsPage() {
  if (WEB) return [h("h3", {}, "Updates and what's new"), h("p", {}, `You have Joydrome ${shortV(S.version)}${fixNo(S.version)}.`), h("p", { class: "note" }, "This version updates by itself. It looks when you open it or come back to it, and starts the new one when nothing is open."),
    h("div", { class: "row", style: "margin: 12px 0" }, h("button", { class: "main", "data-key": "nw-look", onclick: guard(async () => { const r = await JOY.look((v) => toast(`Getting ${shortV(v)}. Keep Joydrome open`)); if (r === "new") return freshStart(); toast({ off: "There is no connection right now", bad: "The new version could not be downloaded. Try again with a better connection", same: "You have the newest version" }[r], r !== "same"); }) }, "Look for a new version")), h("div", { class: "newsbox" }, newsList(NEWS))];
  if (!U) { lookUpdate(); return [h("h3", {}, "Updates and what's new"), h("p", { class: "note" }, "Looking.")]; }
  const f = U.found;
  const line = f && f.state === "ready" ? `${upName(f.version)} is ready. ${U.auto ? (upBusyWith() ? `It installs by itself when ${upBusyWith()}.` : "It installs by itself in a moment.") : "Press Update now to install it."}` : f && f.state === "getting" ? `Downloading ${upName(f.version).replace(/^A/, "a")}, ${Math.round(f.part * 100)}%.`
    : U.why ? U.why : U.checked ? `You have the newest version. Last checked ${when(U.checked)}.` : "No newer version has been found.";
  if (f && f.state === "getting") setTimeout(lookUpdate, 1000);
  return [h("h3", {}, "Updates and what's new"), h("p", {}, `You have Joydrome ${shortV(S.version)}${fixNo(S.version)}.`), h("p", { class: "note", role: "status" }, line),
    h("div", { class: "row", style: "margin: 12px 0" }, f && f.state === "ready" && h("button", { class: "main", "data-key": "nw-go", onclick: () => runUpdate() }, "Update now"),
      h("button", { class: f && f.state === "ready" ? "" : "main", "data-key": "nw-check", disabled: upBusy, onclick: async () => { upBusy = true; repaintNews(); try { U = await api("/api/update/check", {}); } catch (e) { toast(e.message, true); } upBusy = false; lookUpdate(); } }, upBusy ? "Checking" : "Check for updates")),
    field("Install updates by itself", "On: Joydrome updates without asking, never during a game or a party. Off: it asks you first.", h("input", { type: "checkbox", "data-key": "nw-auto", checked: U.auto, onchange: guard(async (e) => { U = await api("/api/update", { auto: e.target.checked }, "PUT"); upFail = 0; repaintNews(); offerUpdate(); }) })),
    h("p", { class: "note" }, "New versions come from ", h("a", { href: U.page, target: "_blank", rel: "noopener" }, U.page.replace("https://", "")), ". Joydrome looks when it opens and every few minutes, and also notices a newer setup file in your Downloads."),
    h("div", { class: "newsbox" }, newsList(NEWS)),
    h("h4", {}, "This app"), h("p", { class: "note" }, U.installed ? `Installed in ${U.program}. Your games and saves are in ${U.home}.` : `Running from ${U.program}. Use the setup file to install it properly.`),
    U.installed && h("div", { class: "row" }, careful("nw-rm", "Remove Joydrome", "Press again to open the remover", guard(async () => { await api("/api/remove", {}); toast("The remover is opening"); })))];
}
$("#newChip").addEventListener("click", () => runUpdate());
