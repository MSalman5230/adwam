# Google Play screenshots

`frame.py` turns full-screen phone captures into the Play listing screenshots in [docs/release/android/assets](../../docs/release/android/assets). It needs Python 3 with Pillow and the repository's installed fonts.

```sh
python tools/store-screenshots/frame.py docs/release/android/assets/raw
```

Each capture is a whole 1080 × 2400 (20:9) screen. Play's recommendation formats need 9:16 portrait images, so the script scales the screen into a 1080 × 1920 canvas under a caption. Play advises against device frames and limits captions to 20% of the image, so the screen sits on the brand background as a rounded card. `SHOTS` in the script sets the order, the raw file for each and the captions.

## Retaking a capture

1. Start the `Pixel_6` emulator, which is 1080 × 2400, and set its time zone to Europe/London, since the Moments use London: `adb shell service call alarm 3 s16 Europe/London`.
2. Install a bundled development APK (see [development setup](../../docs/development-setup.md)) and run Setup: London, prayer times **Push**, **Recommended**, and allow notifications.
3. Pick the screen's state in **Developer tools → Date and time → Moments**, or open `adwam://debug/clock`. The captures use Friday morning, Friday afternoon rain, White Days and Last ten nights.
4. Clean the status bar with Android's demo mode, setting the clock to the Moment's time:

   ```sh
   adb shell settings put global sysui_demo_allowed 1
   adb shell am broadcast -a com.android.systemui.demo -e command enter
   adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 1130
   adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
   adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4 -e fully true
   adb shell am broadcast -a com.android.systemui.demo -e command network -e mobile hide
   adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
   ```

5. Capture with `adb exec-out screencap -p > docs/release/android/assets/raw/<name>.png`. Leave demo mode with `-e command exit`.

For the notification capture, use **Fire the next notification in 10 seconds** in Developer tools, then `adb shell cmd statusbar expand-notifications`. The development build is named Adwam Dev. Set `app_name` to `Adwam` in the generated `android/app/src/main/res/values/strings.xml` before the build, so the notification shows the store name. Set the demo clock to a time that matches the notification text.
