# Inkcast

Inkcast is an Android app for sending pictures to e-ink devices, verified as working on the
Reflection frame. Pick a photo, see how it will look in the panel's own inks, and send it straight
from your phone over Bluetooth. It needs no account, cloud service or Wi-Fi.

<p>
  <img src="docs/screenshots/main.jpg" width="250" alt="A painting previewed in the display's inks, with rotation and fit controls below">
  <img src="docs/screenshots/sending.jpg" width="250" alt="The send page, 61% of the way through sending the painting">
  <img src="docs/screenshots/dark.jpg" width="250" alt="The main screen in the dark theme">
</p>

<sub>Picture: _Landscape with Wheat Sheaves and Rising Moon_, Vincent van Gogh, 1889 (public domain).</sub>

## Features

- **True preview.** The preview is built from the same dithered pixels that get sent.
- **Touch to send.** With a picture ready, touch your phone to an NFC-equipped display to wake it and
  send.
- **Picture controls.** Rotation, fill or fit, crop position, dithering style, brightness, contrast
  and saturation.
- **Light and dark themes.** Follows the phone by default; change it in Settings.
- **Open to more displays.** Each display family is a small driver. The interface, preview and
  dithering are shared.

## Supported displays

| Device           | Panel                                   | Connection                       | Driver         |
| ---------------- | --------------------------------------- | -------------------------------- | -------------- |
| Reflection frame | Six-colour E Ink Spectra 6, 1200 × 1600 | Bluetooth LE, woken by NFC touch | `spectra6-ble` |

The Reflection frame is the only device Inkcast has been tested with. It shows up in the app with a
name starting `FRAME-`. Inkcast is an independent project, not affiliated with the frame's maker.

Have something else? See [Adding a display](#adding-a-display).

## Using it

1. Pick a picture and adjust it.
2. Press **Send**. The first time, choose your display from the list. If it isn't listed, touch the back
   of your phone to it to wake it.
3. From then on, **Send** goes straight to that display. Touch the phone to it when asked, or skip the
   button and just touch.

Colour e-ink is slow, so allow about a minute for the display to redraw. Close any other app that is
connected to the display first. To send to a different display once, press **Use another display** while
sending. To change the one Inkcast uses by default, open Settings with the cog at the top right.

## Building

You need Node 22 or newer, a JDK (tested with 21) in `JAVA_HOME`, and the Android SDK in
`ANDROID_HOME`, including its `cmake;3.31.6` package. Android's default CMake fails on Windows because
of long paths; see `plugins/withCmakeVersion.js`.

```sh
npm install
npx expo prebuild -p android
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

The APK is signed with a debug key, which is fine for installing it yourself but not for
distribution. Google Play Protect may ask you to confirm the install.

For development with live reload, run `npm run android`. Expo Go won't work because the app uses
native Bluetooth and NFC code. The `android/` folder is generated, so change `app.json` instead.

Run the checks with `npm run check`.

## How it works

A picture is cropped and adjusted, reduced to the panel's inks with error-diffusion dithering, packed
into a frame buffer, then handed to the display's driver to encode and send.

| Path                  | Purpose                                                 |
| --------------------- | ------------------------------------------------------- |
| `src/core`            | Shared contracts: `DeviceDriver`, `PanelSpec`, `Device` |
| `src/drivers`         | One file per display family, plus the registry          |
| `src/protocols`       | Message formats, independent of any radio               |
| `src/transport`       | `Channel` interface, Bluetooth LE, and NFC touch        |
| `src/imaging`         | Compose, dither and pack                                |
| `src/codecs`          | Heatshrink, CRC, protobuf and byte helpers              |
| `src/state`, `src/ui` | React hooks and screens                                 |

## Adding a display

1. Implement `DeviceDriver` in `src/drivers`. Describe the panel (size, bits per pixel, inks and
   mounting direction), claim matching advertisements in `match`, and deliver the image in `send`.
2. Add it to `drivers` in `src/drivers/index.ts`.

Discovery, preview, dithering and progress then work without interface changes. `openBleChannel`
covers any device that takes writes and sends notifications on one GATT characteristic.

Ink colours in `src/imaging/panels.ts` are approximations. Measured values for your panel will give
better colour.

## License

[MIT](LICENSE)
