# Arcurate Mobile

Flutter employee self-service app connected to the existing Firebase project
`ebox-d9faa`.

For the project-wide reading path, start with the
[repository README](../../README.md).

## Firebase setup

Android is registered as `com.arcurate.mobile`. To regenerate the Android
Firebase configuration after changing Firebase project settings, run:

```powershell
flutterfire configure --project ebox-d9faa --platforms android --android-package-name com.arcurate.mobile
```

Register the SHA-1 and SHA-256 fingerprints for the Android signing
certificates in Firebase Console before testing Firebase Authentication.
Register the debug certificate for local runs and the release certificate used
to sign production builds.

The generated `lib/firebase_options.dart` and
`android/app/google-services.json` are used by the app. Employee accounts must
sign in with email/password, have a verified email, and be linked to an active
employee profile in the web app's Firestore data.

iOS has not been registered with Firebase yet.

## Run against Firebase

All builds connect directly to the live Firebase project. There is no emulator
or local-data switch. Use a designated test employee for development because
sign-ins, leave requests, and uploaded files affect production data.

```powershell
flutter pub get
flutter run -d <device-id>
```

The app loads employee profile photos, leave requests, company events, and
finalized payslips from Firebase. Leave requests can include one optional PDF,
JPEG, or PNG supporting document (maximum 5 MB); the employee and company
owner/HR can access it. Payslips and PDF attachments open in the platform's
print/save flow.

The Attendance tab lets employees clock in or out and enter decimal hours for
each day, including edits to past timesheets. Clock records and timesheets are
unverified employee reports. The updated Firestore rules and web attendance
backend must be deployed before these screens can be used.
The overview also shows national public holidays after HR selects a SADC
country in web settings. This uses the same configured web service origin as
attendance. Holiday dates and coverage limitations are described in the
[web guide](../web/README.md#public-holidays-and-calendar-events).

## Clock in/out

The Timesheet tab's Clock in/out buttons write directly to Firestore (see the
web README); no server or `ATTENDANCE_ORIGIN` is needed. **Later work:** the
NFC/server API flow below, which needs the web API deployed over HTTPS and
`--dart-define=ATTENDANCE_ORIGIN=...`, is deferred.

## NFC attendance

The app opens an HTTPS attendance link from an NFC tag, retains it while the
employee signs in, and automatically submits it after the verified, active
employee profile loads. A dialog shows the result or a retry option. The first
tap checks in; another tap at least one minute later checks out. Only one of
each is recorded per Africa/Johannesburg calendar day. Attendance is
**unverified** and must be reviewed: a copied link does not prove presence.
See the [web deployment and security guide](../web/README.md#nfc-attendance)
for tag provisioning, backend credentials, review, and limitations.

Before building, select the same canonical HTTPS domain as the web deployment:

- Set `ATTENDANCE_ORIGIN` using `--dart-define`, e.g.
  `flutter run --dart-define=ATTENDANCE_ORIGIN=https://attendance.example`.
  The value must be an HTTPS origin without a path. Unconfigured or mismatched
  links are rejected; tokens are sent only to that origin.
- Android derives its link hostname from `ATTENDANCE_ORIGIN` at build time.
  Without it, the default `attendance.invalid` is intentionally nonfunctional.
  Configure the web association endpoint with the signing certificate
  fingerprint for each build.
- On iOS set the Runner target's `ATTENDANCE_HOST` build setting to the same
  hostname and enable Associated Domains for the Apple app identifier.
  Register iOS with Firebase and regenerate FlutterFire configuration first;
  iOS is currently unsupported by `firebase_options.dart`. Configure the web
  association endpoint with the actual team and bundle identifiers.
- Rebuild and install the app after changing link settings. Test cold launch,
  an already-running app, signed-out resumption, duplicate taps, checkout and
  revoked tags on physical NFC-capable devices. The browser opens when a
  verified app link is unavailable or not selected by the user. On Android 17
  and newer, opening an NFC web link requires tapping the system notification.

**Storage setup is currently blocked:** the Firebase project is on Spark and
has no Storage bucket; the Console says Storage requires Blaze. Authentication
and Firestore use the live project, but profile-photo and attachment Storage
operations will fail until the bucket is provisioned and Storage rules are
deployed.

For the full developer and maintenance reference—including source/component
responsibilities, Firebase data contracts, live-project setup, and validation
steps—see the [mobile app guide](docs/mobile-app.md).
