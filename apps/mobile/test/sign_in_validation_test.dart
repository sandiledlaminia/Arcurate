import 'package:arcurate_mobile/sign_in_validation.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('validateSignInEmail', () {
    test('requires a valid email address', () {
      expect(validateSignInEmail(null), 'Enter your email address.');
      expect(validateSignInEmail('   '), 'Enter your email address.');
      expect(
        validateSignInEmail('not-an-email'),
        'Enter a valid email address.',
      );
      expect(
        validateSignInEmail('person @example.com'),
        'Enter a valid email address.',
      );
      expect(validateSignInEmail('person@example.com'), isNull);
      expect(validateSignInEmail(' person@example.com '), isNull);
    });
  });

  group('signInErrorMessage', () {
    test('does not disclose whether an email address has an account', () {
      const message = 'Email or password is incorrect.';
      expect(signInErrorMessage('user-not-found'), message);
      expect(signInErrorMessage('wrong-password'), message);
      expect(signInErrorMessage('invalid-credential'), message);
    });

    test('explains common sign-in failures', () {
      expect(
        signInErrorMessage('network-request-failed'),
        'Could not connect. Check your internet connection and try again.',
      );
      expect(
        signInErrorMessage('too-many-requests'),
        'Too many sign-in attempts. Wait a moment and try again.',
      );
      expect(
        signInErrorMessage('timeout'),
        'Sign-in timed out. Check your internet connection and try again.',
      );
      expect(
        signInErrorMessage('unrecognized-auth-error'),
        'Could not log in right now. Please try again.',
      );
    });
  });
}
