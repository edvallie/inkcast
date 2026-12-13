# Working on Inkcast

Inkcast is an Android app (Expo, React Native, TypeScript) that sends pictures to e-ink devices. It is
verified on the Reflection frame and built so other displays can be added. The README covers setup
and layout; this file covers how to change the code.

## Commands

```sh
npm run check      # everything below; run before calling work done
npm run typecheck
npm run lint
npm run format     # rewrites files
npm test
npm run coverage   # tests plus coverage thresholds
npm run test:ui    # screen tests
```

## Principles

- **Device details stay in drivers.** Nothing outside `src/drivers` may depend on a particular device.
  If the app needs to know something about one, add it to `DeviceDriver` or `PanelSpec`.
- **Keep logic away from native code.** Files that import native modules (`compose.ts`, `ble.ts`,
  `nfc.ts`) are thin adapters. Decisions, maths and error handling belong in plain modules that run
  under Node, such as `composition.ts` and `connect.ts`.
- **Dependencies point inwards.** `ui` → `state` → `drivers` → `protocols` → `codecs`. Only `ui` and
  `state` import React.
- **Never block the interface.** Work over whole images must yield (`yieldToUi`) and honour an
  `AbortSignal`.
- **Every long operation can be cancelled** and must disconnect from the device, whatever the outcome.
- **Errors are shown to the user.** Write messages that say what to do next.
- Keep names plain and comments rare. Comments explain why, not what.

## Protocol and hardware rules

These were learned the hard way. Don't change them without testing on a device.

- Bluetooth packets never exceed 512 bytes, even when the MTU allows more. Larger ones crash the
  Bluetooth service on some Android versions.
- Listen for a device before connecting. It may be asleep, and Android can't connect to some
  addresses it hasn't heard recently.
- Start listening for a reply before writing the request.
- `PanelSpec.baseTurns` corrects for how a panel is mounted. Fix a picture that arrives upside down
  there, not in the interface.
- Compressed output must stay byte-identical to `tests/fixtures/vectors.json`. Don't regenerate the
  fixture to make a test pass.
- Mark anything about a protocol that is a guess as unconfirmed.

## Testing

There are two kinds, because React Native's components don't load in plain Node:

- **Logic:** `tests/*.test.ts`, on Node's test runner, with shared fakes in `tests/support`. Put new
  tests here unless they need a screen.
- **Screens:** `tests/ui/*.test.tsx`, on Jest with React Native Testing Library. They run the whole app
  against the fake phone in `tests/ui/phone.ts` and check that each button does the right thing. Find
  things by what the user sees, and don't add snapshot tests.

- Test behaviour through public functions. Use fakes (`FakeChannel`, a fake `Radio`), not module mocks. The
  exception is `tests/ui/setup.ts`, which replaces native modules and their adapters for screen tests.
- A bug fix comes with a test that fails without it.
- Use mock timers for timeouts. Tests must not wait in real time.
- Use made-up device names and addresses.

### Coverage thresholds

`npm run coverage` fails below these:

| Scope                    | Lines | Functions | Branches |
| ------------------------ | ----- | --------- | -------- |
| All measured code        | 95%   | 95%       | 85%      |
| Any single measured file | 90%   | –         | –        |

Branches are lower because compiling TypeScript adds branches that don't exist in the source. Don't
write tests just to raise a number.

`.c8rc.json` leaves out `src/ui` and `src/state`, which the screen tests cover without a threshold, and
`compose.ts`, `ble.ts` and `nfc.ts`, which need Android. It also leaves out files with only types.
Everything else counts, including files no test loads. Move logic out of an excluded file rather than
adding to the list.

Check changes to excluded code on a device or emulator, and say what you checked. For anything that
touches sending, send a real picture and look at the result.

## Expo

- Expo's APIs change every release. Check the docs for the version in `package.json`:
  `https://docs.expo.dev/versions/v<major>.0.0/`.
- Add packages with `npx expo install`, which picks compatible versions.
- Only use icons from `expo-symbols`, through `src/ui/Icon.tsx`: `<Icon name="settings" size={24} />`.
  Names come from [Material Symbols](https://fonts.google.com/icons). Don't add another icon library.
- `android/` is generated. Change `app.json` or a plugin in `plugins/` instead.
- Expo Go won't run this app, because it uses native Bluetooth and NFC code.

## Before committing

- `npm run check` passes.
- Don't add agent attribution to commits or pull requests: no `Co-Authored-By` lines for AI tools and no
  "Generated with" footers.
- The README is still accurate, especially the list of supported displays. Only list a device after
  sending a picture to a real one.
- No personal data, device addresses, signing keys or anything from `.local/`.
