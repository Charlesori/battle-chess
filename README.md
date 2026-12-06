# Battle Chess (beta)

Chess in a 3D stadium, with race armies, battle scenes on every capture, and rewards to unlock.

- `src/`: the game (rules engine `chess.js`, computer player `ai.js`, UI and 3D scene)
- `src/config.js`: Firebase settings for online play
- `android/`: Capacitor Android project
- `assets/`: lists of the free 3D models, music and sounds used, and the raw downloads
- Every push to `main` builds an APK through GitHub Actions and publishes it under **Releases**.

## Install on a phone
Open the latest release on the phone, download `BattleChess-beta-N.apk`, open it and allow installing from unknown sources.

## Signing
Add repository secrets `BC_KEYSTORE_B64` (base64 of the release keystore) and `BC_KEYSTORE_PASSWORD`. Without them the build makes a debug APK.
