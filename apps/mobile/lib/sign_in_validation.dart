String? validateSignInEmail(String? value) {
  final email = value?.trim() ?? '';
  if (email.isEmpty) return 'Enter your email address.';
  if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)) {
    return 'Enter a valid email address.';
  }
  return null;
}

String signInErrorMessage(String code) {
  return switch (code) {
    'invalid-email' => 'Enter a valid email address.',
    'invalid-credential' ||
    'invalid-login-credentials' ||
    'user-not-found' ||
    'wrong-password' => 'Email or password is incorrect.',
    'user-disabled' => 'This account is disabled. Contact your company admin.',
    'too-many-requests' =>
      'Too many sign-in attempts. Wait a moment and try again.',
    'network-request-failed' =>
      'Could not connect. Check your internet connection and try again.',
    'timeout' =>
      'Sign-in timed out. Check your internet connection and try again.',
    'operation-not-allowed' =>
      'Email and password sign-in is unavailable. Contact your company admin.',
    _ => 'Could not log in right now. Please try again.',
  };
}
