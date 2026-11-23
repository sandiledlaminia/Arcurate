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

**Storage setup is currently blocked:** the Firebase project is on Spark and
has no Storage bucket; the Console says Storage requires Blaze. Authentication
and Firestore use the live project, but profile-photo and attachment Storage
operations will fail until the bucket is provisioned and Storage rules are
deployed.

For the full developer and maintenance reference—including source/component
responsibilities, Firebase data contracts, live-project setup, and validation
steps—see the [mobile app guide](docs/mobile-app.md).
