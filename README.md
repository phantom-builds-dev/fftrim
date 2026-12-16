# FFtrim

FFtrim is a free Windows app intended for sharing game clips after a single click.
FFtrim can compress (decrease the file size to fit upload limits), trim (adjust the
start and end time of the clip), crop (adjust the visible area of the video) and
adjust the microphone* and game audio separately.

*FFtrim is mainly focused on clips recorded with **NVIDIA ShadowPlay** and **AMD Adrenalin**, specifically when the microphone is recorded separately from the game
audio. Individual audio control might not work correctly outside of this intended use case.

## AI disclosure

FFtrim was written with the help of Claude, Anthropic's AI model. That holds for
most of the codebase and especially for the video encoding logic. That logic came
out of working with it, not out of any prior expertise on my part.

I am saying so for two reasons. The first is that this is not a prompt pasted
into a generator and shipped as is. I've tested all settings in the app to the best of my ability on my own files, and introduced fixes where necessary.
Choices that looked obvious in earlier iterations got rewritten because they
produced bad output and did not survive testing.

The second is the warning that comes with that. I studied computer science, so I
know what to look for in code, even in a library I don't have experience with.
However, knowing what to look for is not the same as having seen all of it, or even understanding all of it. I did not write every line, and I would not claim to be able to reproduce all of this from memory or to have validated every path through it. If any of it matters to you, read the code.

## Downloading and installing

Go to the Releases page: https://github.com/phantom-builds-dev/fftrim/releases

Under the latest release, download `fftrim-1.1.0-setup.exe`. Run the installer
and step through it. It will ask where to install and whether to add a desktop
shortcut.

FFtrim isn't code-signed, so Windows will most likely show a "Windows protected your
PC" SmartScreen warning the first time you run the installer. That's expected for an
unsigned app, and nothing is wrong. Click "More info", then "Run anyway" to continue.

## Using the app

These shortcuts are active whenever a file is loaded and the focus is not in a
text field.

| Key       | Action                           |
| --------- | -------------------------------- |
| `Space`   | Play / pause                     |
| `←` / `→` | Back / forward 10 seconds        |
| `,` / `.` | Step one frame back / forward    |
| `I` / `O` | Set trim start / end to playhead |
| `F`       | Hide / show the controls panel   |
| `C`       | Start / finish cropping          |
| `Enter`   | Export                           |

Clicking the crop button or pressing `C` toggles crop mode. In crop mode, you can
drag the edges or corners to resize the box, or drag inside it to move the whole box.
You can also fine-tune the last edge or corner you dragged with the arrow keys:
2 pixels per step, or 10 pixels per step while holding `Shift`.
Pressing `Enter` or `C` again while in crop mode finishes the crop.
The preview shows the whole original video while in crop mode, and the cropped
version after you exit crop mode.

After an export, the saved video appears in place of the **Export** button.
From there, you can drag it straight into Discord or a folder.
Not happy with the result? Change a setting and export again.

A clip with audio gets a volume slider that goes from 0% to 300%, where 100% is the
default. Double-click a slider to set it back to 100%. The preview plays the volume
that is currently selected, so you can listen before exporting.

Clips that record the microphone separately also get a **Microphone** row in the
controls panel:

- **NVIDIA ShadowPlay**, only when "Separate both tracks" is turned on in the
  audio settings. The microphone is then the second audio track of the video.
  A video file does not show which software recorded it, so FFtrim treats
  every video with exactly two audio tracks as a ShadowPlay clip. A
  two-track video from other software, such as OBS, also gets a
  **Microphone** row. If its second track is not only your microphone, turn
  off **Include microphone**.
- **AMD Adrenalin**, only when "Separate microphone track" is turned on in the
  recording settings. The microphone is then an m4a file next to the video, with
  the same name or the same name plus a suffix such as `_mic`. If the folder has
  m4a files but none of them match, **Choose file** lets you pick the right one.

**Include microphone** is on by default. The preview then plays the microphone
along with the game audio, and the export mixes both into one track. The
microphone and the game audio each have their own volume slider, so you can
balance them. Turn **Include microphone** off to keep only the game audio.

If you hear your voice before or after the picture, set **Delay** in the
**Microphone** row while the clip plays. A positive delay plays the microphone
later, a negative one earlier, up to 2 seconds either way. The buttons move it by
10 ms, or by 100 ms with `Shift`, and you can also type a value. The export uses
the same delay.

FFtrim remembers the target, the custom size, the encoder, the microphone volume
and delay, the folder you last saved to, and whether the controls panel is
hidden. Choices for one clip start again for each clip: the trim points, the
crop, the mute toggle, the game audio volume, the microphone choice and the
folder the source came from.

## Size and quality

Choose a target size of 20, 50, 100 or 500 MB, or type your own size. The
exported file never goes over the target, because FFtrim aims slightly below it.
Choose **None** if the size does not matter.

If the trimmed clip already fits under the target, FFtrim keeps the original
quality. If it does not fit, FFtrim lowers the quality just enough to make it
fit. When that is not enough, it also makes the picture smaller: 1080p, 720p,
480p, then 360p. Clips recorded above 30 fps, such as 60 or 144 fps, keep their
smooth motion down to 720p. After that, FFtrim lowers the frame rate to 30 fps
before it makes the picture smaller again. It never goes below 30 fps.

If the clip is too long for the target, FFtrim shows the smallest target that
works. Choose a larger target or trim the clip shorter to export it.

The estimate, to the left of the **Export** button, shows the expected size and
resolution before you export. To calculate it, FFtrim encodes a few seconds of
the clip, so it can take a moment to update after you change something.

Cropping also helps the file size. The part you crop away, such as the taskbar
or a black border, takes no space in the file, so the rest of the picture gets
more quality. While you drag the crop box, the estimate is a quick guess. When
you finish cropping, FFtrim measures it again.

**H.264** is the default encoder and plays almost everywhere. **H.265** gives
better quality at the same size, but some browsers, apps and older devices
cannot play it. Choose it only if you know where the video will be watched.

Muting the clip removes the audio, which leaves a little more room for the
video. FFtrim always encodes the clip again, so it starts and ends exactly where
you put the trim handles.

## File access

FFtrim only reads the videos you open and their microphone files, and only
writes the file you save. It never changes or overwrites your original clip.

## Licence

Copyright (C) 2026 phantom-builds.

FFtrim is free software: you can redistribute it and/or modify it under the
terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later
version. It is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. See `LICENSE` for the full text.

All of FFtrim is GPLv3, not only the bundled FFmpeg and FFprobe. If you have a
release build, you have the right to the source code it was built from. The
source code is at <https://github.com/phantom-builds-dev/fftrim>.

## Bundled FFmpeg

FFmpeg and FFprobe are installed with FFtrim as separate programs. They come
from the `ffmpeg-static` and `@ffprobe-installer/ffprobe` packages. Both are
GPLv3, the same licence as FFtrim. Both are gyan.dev builds with the same
`essentials` configuration. FFmpeg is version 6.1.1. FFprobe is a development
snapshot from nine months earlier. The source code of each is a commit in the
same repository. The versions, the build configurations and these commits are
in `THIRD-PARTY-NOTICES.md`. This file is installed with the app in
`resources/licenses/`, next to the licence text.
