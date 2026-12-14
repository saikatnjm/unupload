/* The console signature every project by Saikat Roy carries: the name, the sleepy sloth, a line about this
   project, and where to find him. Open the browser's developer tools (F12) to see it. */
(function () {
  if (!window.console || !console.log) return;
  var name = String.raw` ___    _    ___  _  __   _    _____    ___   ___  __   __
/ __|  /_\  |_ _|| |/ /  /_\  |_   _|  | _ \ / _ \ \ \ / /
\__ \ / _ \  | | | ' <  / _ \   | |    |   /| (_) | \ V /
|___//_/ \_\|___||_|\_\/_/ \_\  |_|    |_|_\ \___/   |_|   `;
  var sloth = String.raw`
  ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
     \\\    ||                ||    ///
       \\\  ||                ||  ///
          .-''--------------''-.
         /     .--.    .--.     \
        |     ( -- )  ( -- )     |        z
        |      '--'    '--'      |      z
         \          __          /     z
          '.       \__/       .'
            '-..__________..-'
`;
  var accent = "color:#ff9a47;font-weight:bold", text = "color:#94a3b8";
  console.log("%c" + name, accent + ";font-family:monospace;line-height:1.1");
  console.log("%c" + sloth, "color:#ffb98a;font-family:monospace;line-height:1.15");
  console.log(
    "%cHey, you opened the console. Respect. 🦥\n\n" +
    "%cGo on, check the Network tab: your file isn't in there. The sloth checked. Slowly.\n" +
    "Unupload never uploads anything. Neither does the sloth, mostly because that would mean getting up.\n\n" +
    "Made by Saikat Roy → %chttps://saikatroy.netlify.app/\n" +
    "%cSaved you a subscription? Buy me a coffee ☕ → %chttps://buymeacoffee.com/njmsaikat",
    accent + ";font-size:14px", text, accent, text, accent
  );
})();
