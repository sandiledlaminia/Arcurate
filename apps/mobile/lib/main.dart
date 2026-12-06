import 'dart:async';

import 'package:app_links/app_links.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import 'employee_storage.dart';
import 'attendance.dart';
import 'daily_clock_gate.dart';
import 'employee_portal.dart';
import 'firebase_options.dart';
import 'sign_in_validation.dart';
import 'widgets/app_fields.dart';
import 'widgets/particle_background.dart';
import 'widgets/segmented_loading_indicator.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  runApp(const ArcurateApp());
}

class ArcurateApp extends StatefulWidget {
  const ArcurateApp({super.key});

  @override
  State<ArcurateApp> createState() => _ArcurateAppState();
}

class _ArcurateAppState extends State<ArcurateApp> {
  ThemeMode _themeMode = ThemeMode.dark;
  final _pendingTap = ValueNotifier<AttendanceTap?>(null);
  final _messengerKey = GlobalKey<ScaffoldMessengerState>();
  StreamSubscription<Uri>? _links;

  @override
  void initState() {
    super.initState();
    _links = AppLinks().uriLinkStream.listen(
      (uri) {
        final tap = AttendanceTap.fromUri(uri);
        if (tap == null) {
          _messengerKey.currentState?.showSnackBar(
            const SnackBar(
              content: Text('Invalid attendance link or app configuration.'),
            ),
          );
        } else {
          _pendingTap.value = tap;
        }
      },
      onError: (Object error) {
        _messengerKey.currentState?.showSnackBar(
          SnackBar(content: Text('Could not open attendance link: $error')),
        );
      },
    );
  }

  @override
  void dispose() {
    _links?.cancel();
    _pendingTap.dispose();
    super.dispose();
  }

  void _toggleTheme() {
    setState(() {
      _themeMode = _themeMode == ThemeMode.light
          ? ThemeMode.dark
          : ThemeMode.light;
    });
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Arcurate',
      scaffoldMessengerKey: _messengerKey,
      theme: _buildTheme(Brightness.light),
      darkTheme: _buildTheme(Brightness.dark),
      themeMode: _themeMode,
      home: AuthGate(onToggleTheme: _toggleTheme, pendingTap: _pendingTap),
    );
  }
}

ThemeData _buildTheme(Brightness brightness) {
  final isDark = brightness == Brightness.dark;
  final scheme = isDark
      ? const ColorScheme.dark(
          surface: Color(0xFF191A1C),
          primary: Color(0xFFD4D4D8),
          onPrimary: Color(0xFF18181B),
          secondary: Color(0xFF96999F),
          outline: Color(0xFF303236),
          error: Color(0xFFFF6B81),
        )
      : const ColorScheme.light(
          surface: Colors.white,
          primary: Color(0xFF52525B),
          onPrimary: Colors.white,
          secondary: Color(0xFF71717A),
          outline: Color(0xFFE4E4E7),
          error: Color(0xFFB3263E),
        );

  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: isDark
        ? const Color(0xFF111214)
        : const Color(0xFFF5F5F5),
    cardTheme: CardThemeData(
      color: scheme.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        side: BorderSide(color: scheme.outline),
        borderRadius: BorderRadius.zero,
      ),
    ),
    dividerTheme: DividerThemeData(color: scheme.outline, thickness: 1),
    // Mirrors the web `.field` class: square, thin border, 44px tall, 14px text.
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: isDark ? const Color(0xFF111214) : const Color(0xFFF5F5F5),
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      hintStyle: TextStyle(
        color: scheme.secondary.withValues(alpha: 0.7),
        fontSize: 14,
      ),
      errorStyle: TextStyle(color: scheme.error, fontSize: 12),
      border: _fieldBorder(scheme.outline),
      enabledBorder: _fieldBorder(scheme.outline),
      disabledBorder: _fieldBorder(scheme.outline.withValues(alpha: 0.55)),
      focusedBorder: _fieldBorder(scheme.primary, width: 2),
      errorBorder: _fieldBorder(scheme.error),
      focusedErrorBorder: _fieldBorder(scheme.error, width: 2),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      shape: _squareBorder(scheme.outline),
      titleTextStyle: TextStyle(
        color: scheme.onSurface,
        fontSize: 18,
        fontWeight: FontWeight.w700,
      ),
    ),
    datePickerTheme: DatePickerThemeData(
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      shape: _squareBorder(scheme.outline),
    ),
    popupMenuTheme: PopupMenuThemeData(
      color: scheme.surface,
      surfaceTintColor: Colors.transparent,
      shape: _squareBorder(scheme.outline),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(shape: const RoundedRectangleBorder()),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        shape: const RoundedRectangleBorder(),
        side: BorderSide(color: scheme.outline),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(shape: const RoundedRectangleBorder()),
    ),
    // The selected destination uses the light grey primary, never black.
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: isDark
          ? const Color(0xFF111214)
          : const Color(0xFFF5F5F5),
      indicatorColor: scheme.primary.withValues(alpha: 0.14),
      iconTheme: WidgetStateProperty.resolveWith(
        (states) => IconThemeData(
          color: states.contains(WidgetState.selected)
              ? scheme.primary
              : scheme.secondary,
        ),
      ),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontSize: 12,
          fontWeight: states.contains(WidgetState.selected)
              ? FontWeight.w600
              : FontWeight.w500,
          color: states.contains(WidgetState.selected)
              ? scheme.primary
              : scheme.secondary,
        ),
      ),
    ),
  );
}

OutlineInputBorder _fieldBorder(Color color, {double width = 1}) =>
    OutlineInputBorder(
      borderRadius: BorderRadius.zero,
      borderSide: BorderSide(color: color, width: width),
    );

RoundedRectangleBorder _squareBorder(Color color) => RoundedRectangleBorder(
  borderRadius: BorderRadius.zero,
  side: BorderSide(color: color),
);

class AuthGate extends StatefulWidget {
  const AuthGate({
    super.key,
    required this.onToggleTheme,
    required this.pendingTap,
  });

  final VoidCallback onToggleTheme;
  final ValueNotifier<AttendanceTap?> pendingTap;

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  late final Stream<User?> _userChanges;

  @override
  void initState() {
    super.initState();
    _userChanges = FirebaseAuth.instance.userChanges();
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: _userChanges,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const _LoadingScreen();
        }
        if (snapshot.hasError) {
          return _ErrorScreen(message: snapshot.error.toString());
        }

        final user = snapshot.data;
        if (user == null) {
          return SignInPage(onToggleTheme: widget.onToggleTheme);
        }
        if (!user.emailVerified) {
          return EmailVerificationPage(
            user: user,
            onToggleTheme: widget.onToggleTheme,
          );
        }

        return EmployeeProfileGate(
          key: ValueKey(user.uid),
          user: user,
          onToggleTheme: widget.onToggleTheme,
          pendingTap: widget.pendingTap,
        );
      },
    );
  }
}

class EmployeeProfileGate extends StatefulWidget {
  const EmployeeProfileGate({
    super.key,
    required this.user,
    required this.onToggleTheme,
    required this.pendingTap,
  });

  final User user;
  final VoidCallback onToggleTheme;
  final ValueNotifier<AttendanceTap?> pendingTap;

  @override
  State<EmployeeProfileGate> createState() => _EmployeeProfileGateState();
}

class _EmployeeProfileGateState extends State<EmployeeProfileGate> {
  late Future<EmployeeIdentity> _identity;

  @override
  void initState() {
    super.initState();
    _identity = loadEmployeeIdentity(widget.user);
  }

  void _reload() {
    setState(() {
      _identity = loadEmployeeIdentity(widget.user);
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<EmployeeIdentity>(
      future: _identity,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const _LoadingScreen();
        }
        if (snapshot.hasError) {
          return _ErrorScreen(
            message: snapshot.error.toString(),
            onRetry: _reload,
            onSignOut: () => FirebaseAuth.instance.signOut(),
          );
        }
        return AttendanceHandler(
          pendingTap: widget.pendingTap,
          child: DailyClockGate(
            identity: snapshot.requireData,
            child: EmployeePortal(
              identity: snapshot.requireData,
              onToggleTheme: widget.onToggleTheme,
            ),
          ),
        );
      },
    );
  }
}

Future<EmployeeIdentity> loadEmployeeIdentity(User user) async {
  final db = FirebaseFirestore.instance;
  final userSnapshot = await db.collection('users').doc(user.uid).get();
  final userData = userSnapshot.data();
  final tenantId = userData?['tenantId'];
  final employeeId = userData?['employeeId'];
  if (tenantId is! String || employeeId is! String) {
    throw StateError('This account is not linked to an employee profile.');
  }

  final employeeRef = db
      .collection('tenants')
      .doc(tenantId)
      .collection('employees')
      .doc(employeeId);
  final tenantRef = db.collection('tenants').doc(tenantId);
  final snapshots = await Future.wait([employeeRef.get(), tenantRef.get()]);
  final employeeSnapshot = snapshots[0];
  final tenantSnapshot = snapshots[1];
  final employee = employeeSnapshot.data();
  if (employee == null || employee['status'] != 'active') {
    throw StateError('This employee profile is not active.');
  }

  final name = employee['fullName'];
  final jobTitle = employee['jobTitle'];
  if (name is! String || jobTitle is! String) {
    throw StateError('Your employee profile is incomplete.');
  }
  final photoUrl = employee['photoUrl'];

  final companyName = tenantSnapshot.data()?['name'];
  return EmployeeIdentity(
    uid: user.uid,
    email: user.email ?? '',
    tenantId: tenantId,
    employeeId: employeeId,
    employeeName: name,
    jobTitle: jobTitle,
    companyName: companyName is String ? companyName : '',
    profilePhotoPath: photoUrl is String && photoUrl.isNotEmpty
        ? employeeProfilePhotoPath(tenantId, employeeId)
        : null,
  );
}

class SignInPage extends StatefulWidget {
  const SignInPage({super.key, required this.onToggleTheme});

  final VoidCallback onToggleTheme;

  @override
  State<SignInPage> createState() => _SignInPageState();
}

class _SignInPageState extends State<SignInPage> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _isSubmitting = false;
  String? _error;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    if (_isSubmitting) return;
    if (!_formKey.currentState!.validate()) return;

    FocusScope.of(context).unfocus();
    setState(() {
      _isSubmitting = true;
      _error = null;
    });
    try {
      await FirebaseAuth.instance
          .signInWithEmailAndPassword(
            email: _emailController.text.trim(),
            password: _passwordController.text,
          )
          .timeout(const Duration(seconds: 30));
    } on FirebaseAuthException catch (error) {
      if (mounted) {
        setState(() => _error = signInErrorMessage(error.code));
      }
    } on TimeoutException {
      if (mounted) {
        setState(() => _error = signInErrorMessage('timeout'));
      }
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: ParticleBackground(
        child: SafeArea(
          child: Stack(
            children: [
              Center(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(24, 56, 24, 56),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 384),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                IconsaxPlusBold.hierarchy_square_3,
                                color: Color(0xFF8B5CF6),
                                size: 30,
                              ),
                              SizedBox(width: 8),
                              Text(
                                'arcurate',
                                style: TextStyle(
                                  fontSize: 32,
                                  fontWeight: FontWeight.w800,
                                  height: 1,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),
                        Text(
                          'For seamless, spot on & accurate Operations for your business.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: Theme.of(context).colorScheme.secondary,
                            fontSize: 14,
                            height: 1.5,
                          ),
                        ),
                        const SizedBox(height: 28),
                        Container(
                          padding: const EdgeInsets.all(24),
                          decoration: BoxDecoration(
                            color: Theme.of(context).colorScheme.surface,
                            border: Border.all(
                              color: Theme.of(context).colorScheme.outline,
                            ),
                          ),
                          child: Form(
                            key: _formKey,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                const Text(
                                  'Employee self-service',
                                  style: TextStyle(
                                    color: Color(0xFF71717A),
                                    fontSize: 13,
                                    fontWeight: FontWeight.w500,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                const Text(
                                  'Log in',
                                  style: TextStyle(
                                    fontSize: 28,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  'Use your employee account to access your portal.',
                                  style: TextStyle(
                                    color: Theme.of(context)
                                        .colorScheme
                                        .secondary,
                                  ),
                                ),
                                const SizedBox(height: 24),
                                AppTextField(
                                  label: 'Email',
                                  controller: _emailController,
                                  keyboardType: TextInputType.emailAddress,
                                  autofillHints: const [AutofillHints.username],
                                  validator: validateSignInEmail,
                                ),
                                const SizedBox(height: 14),
                                AppTextField(
                                  label: 'Password',
                                  controller: _passwordController,
                                  obscureText: true,
                                  autofillHints: const [AutofillHints.password],
                                  validator: (value) =>
                                      value == null || value.isEmpty
                                      ? 'Enter your password.'
                                      : null,
                                  onFieldSubmitted: (_) => _signIn(),
                                ),
                                if (_error != null) ...[
                                  const SizedBox(height: 12),
                                  _InlineMessage(
                                    message: _error!,
                                    isError: true,
                                  ),
                                ],
                                const SizedBox(height: 18),
                                SizedBox(
                                  height: 48,
                                  child: FilledButton(
                                    onPressed: _isSubmitting ? null : _signIn,
                                    style: FilledButton.styleFrom(
                                      shape: const RoundedRectangleBorder(),
                                    ),
                                    child: _isSubmitting
                                        ? const SegmentedLoadingIndicator(
                                            segmentSize: 2,
                                          )
                                        : const Text('Log in'),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              Positioned(
                top: 4,
                right: 8,
                child: IconButton(
                  tooltip: 'Toggle theme',
                  onPressed: widget.onToggleTheme,
                  icon: Icon(
                    Theme.of(context).brightness == Brightness.light
                        ? LucideIcons.moon
                        : LucideIcons.sun,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class EmailVerificationPage extends StatefulWidget {
  const EmailVerificationPage({
    super.key,
    required this.user,
    required this.onToggleTheme,
  });

  final User user;
  final VoidCallback onToggleTheme;

  @override
  State<EmailVerificationPage> createState() => _EmailVerificationPageState();
}

class _EmailVerificationPageState extends State<EmailVerificationPage> {
  String? _message;
  bool _sending = false;
  bool _checking = false;

  Future<void> _sendVerification() async {
    setState(() {
      _sending = true;
      _message = null;
    });
    try {
      await widget.user.sendEmailVerification();
      if (mounted) {
        setState(() => _message = 'Verification email sent.');
      }
    } on FirebaseAuthException catch (error) {
      if (mounted) setState(() => _message = error.message ?? error.code);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _checkVerification() async {
    setState(() {
      _checking = true;
      _message = null;
    });
    try {
      await widget.user.reload();
      final currentUser = FirebaseAuth.instance.currentUser;
      if (currentUser?.emailVerified == true) {
        await currentUser!.getIdToken(true);
      } else if (mounted) {
        setState(() => _message = 'Your email is not verified yet.');
      }
    } on FirebaseAuthException catch (error) {
      if (mounted) setState(() => _message = error.message ?? error.code);
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: _portalAppBar(
        context,
        onToggleTheme: widget.onToggleTheme,
        onSignOut: () => FirebaseAuth.instance.signOut(),
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Verify your email',
                  style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 10),
                Text(
                  'Verify ${widget.user.email ?? 'your email address'} before '
                  'accessing the employee portal.',
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.secondary,
                    height: 1.5,
                  ),
                ),
                if (_message != null) ...[
                  const SizedBox(height: 14),
                  _InlineMessage(message: _message!, isError: false),
                ],
                const SizedBox(height: 18),
                OutlinedButton(
                  onPressed: _sending ? null : _sendVerification,
                  child: _sending
                      ? const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            SegmentedLoadingIndicator(segmentSize: 2),
                            SizedBox(width: 8),
                            Text('Sending...'),
                          ],
                        )
                      : const Text('Resend verification email'),
                ),
                const SizedBox(height: 8),
                FilledButton(
                  onPressed: _checking ? null : _checkVerification,
                  style: FilledButton.styleFrom(
                    shape: const RoundedRectangleBorder(),
                  ),
                  child: _checking
                      ? const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            SegmentedLoadingIndicator(segmentSize: 2),
                            SizedBox(width: 8),
                            Text('Checking...'),
                          ],
                        )
                      : const Text('I have verified my email'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _LoadingScreen extends StatelessWidget {
  const _LoadingScreen();

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(child: SegmentedLoadingIndicator(segmentSize: 8)),
    );
  }
}

class _ErrorScreen extends StatelessWidget {
  const _ErrorScreen({required this.message, this.onRetry, this.onSignOut});

  final String message;
  final VoidCallback? onRetry;
  final Future<void> Function()? onSignOut;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Could not load your portal',
                  style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 10),
                Text(
                  message,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
                const SizedBox(height: 16),
                if (onRetry != null)
                  FilledButton(
                    onPressed: onRetry,
                    style: FilledButton.styleFrom(
                      shape: const RoundedRectangleBorder(),
                    ),
                    child: const Text('Try again'),
                  ),
                if (onSignOut != null) ...[
                  const SizedBox(height: 8),
                  OutlinedButton(
                    onPressed: onSignOut,
                    child: const Text('Log out'),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _InlineMessage extends StatelessWidget {
  const _InlineMessage({required this.message, required this.isError});

  final String message;
  final bool isError;

  @override
  Widget build(BuildContext context) {
    return Text(
      message,
      style: TextStyle(
        color: isError
            ? Theme.of(context).colorScheme.error
            : const Color(0xFF0F7B4F),
        fontSize: 13,
      ),
    );
  }
}

PreferredSizeWidget _portalAppBar(
  BuildContext context, {
  required VoidCallback onToggleTheme,
  Future<void> Function()? onSignOut,
}) {
  return AppBar(
    elevation: 0,
    scrolledUnderElevation: 0,
    surfaceTintColor: Colors.transparent,
    title: Row(
      children: [
        Container(
          width: 30,
          height: 30,
          color: Theme.of(context).colorScheme.primary,
          alignment: Alignment.center,
          child: Icon(
            IconsaxPlusBold.hierarchy_square_3,
            size: 18,
            color: Theme.of(context).colorScheme.onPrimary,
          ),
        ),
        const SizedBox(width: 10),
        const Text(
          'arcurate',
          style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
        ),
      ],
    ),
    actions: [
      IconButton(
        tooltip: 'Toggle theme',
        onPressed: onToggleTheme,
        icon: Icon(
          Theme.of(context).brightness == Brightness.light
              ? LucideIcons.moon
              : LucideIcons.sun,
        ),
      ),
      if (onSignOut != null)
        IconButton(
          tooltip: 'Log out',
          onPressed: onSignOut,
          icon: const Icon(LucideIcons.logOut),
        ),
    ],
    bottom: PreferredSize(
      preferredSize: const Size.fromHeight(1),
      child: Container(color: Theme.of(context).dividerColor, height: 1),
    ),
  );
}
