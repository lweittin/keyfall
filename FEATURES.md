Feature Removal

> ✅ DONE — Live tab, UI menu option for midi controller and export. These features should be replaced with a gear symbol that provides access to a settings menu for general options. (Display note toggle, Language, Chord read out toggle, transpose etc..)

> ✅ DONE — telemetry and whatnot

> ✅ DONE — sight reading practice in main menu


Bugs

> ⏸ BACKBURNER (partly fixed: leaked instruments now disposed; some instruments still break audio, needs testing to find which) — choosing any instrument other than the default piano will cause the audio crackle issue. Certain instruments will permanently stop the audio from functioning correctly and require a hard restart of the program in order to fix.
 

> ✅ DONE — add the Meowsic_Cat soundfont as an instrument (Cat preset)

Learning Tab

> ✅ DONE — wait mode is not working as intended. Pressing the button only occasionally working as intended and allows the piano roll to progress without stopping it. This should work every time the button is pressed. Pressing it a second time should resume the process of stopping at each individual note.

> ✅ DONE — Remove the record/score system. Without a midi keyboard it’s a waste of real estate.

> ✅ DONE (+ added a Previous note button beside it) — reposition the next note button aligned far left of the menu to better align with thumb positioning.

> ✅ DONE (tap A / tap B, labelled markers, Wait holds at loop start) — loop function is very janky, I could not get the track to loop correctly. The ui is confusing and there is not a clear indicator which little tab is for the beginning of the loop and which one is for the end.

> ✅ DONE (home/splash card fits short landscape screens; Learn/Play checked) — make the main menu for learn and play mode more mobile friendly, all ui elements should fit within the confines of the screen. 

Play mode

> ✅ DONE — move transpose button into the setting menu

> ✅ DONE (two tiers: transport + progress | speed, note height, volume) — The controls in the play menu are very squished, maybe use the same formatting as Learning mode to keep the UI clean, break it up into two tiers with the track bar  and play button on top, sliders for playback speed, note height, mute button on the bottom.

> ✅ DONE — Remove volume slider from controls, possibly set a global volume in the setting menu defaulted to 100%, volume can be controlled with the phone itself.

Other

> ✅ DONE (default 140%, Settings → Letter size 100–200%) — make the letters on the notes slightly larger so they’re readable at a distance, possible size setting in the settings menu

> ✅ DONE — color sharps a slightly darker shade so they’re easier to distinguish while they’re falling. 

> ✅ DONE (grip touch-action, one measure per drag, no blur while dragging) — there is a bug with the control menu in both play and learn mode preventing them from being smoothly moved when the grip is touched, it lags and it's very difficult to put the controls where you desire them. (Hint from testing: once the menu is closed, the small icon that replaces it drags smoothly, so the lag is specific to the full menu.)


> ✅ DONE — Custom theme sphere in Settings with a colour wheel for note, sharp and letter colours; built-in themes now darken sharps to 45% so they stand out.


> ✅ DONE — Song library: every MIDI you open is kept (up to 500) and listed in the open-MIDI screen with search, rename and delete.

> ✅ DONE — midee logo as the app icon.

> ✅ DONE — Signed 1.0 release on GitHub instead of the debug build.


> ✅ DONE — Startup splash: midee logo on black with the version; start menu gets an X (closes to the piano roll for free play) and the song library; GitHub fork renamed Keyfall.


> ✅ DONE — Custom theme: every track gets its own colour (track 1 = your pick, the rest step round the colour wheel; sharps darken the same way). App renamed Keyfall wherever it shows.


> ✅ DONE — Bug: a sharp lit its key in the track colour, not the darker shade of the note that hit it. Keys, particles and your own played notes now use the same colour as the falling note.
