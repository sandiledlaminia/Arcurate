import 'package:firebase_auth/firebase_auth.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import 'employee_portal.dart';
import 'widgets/employee_avatar.dart';
import 'widgets/segmented_loading_indicator.dart';

class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key, required this.identity});

  final EmployeeIdentity identity;

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  bool _signingOut = false;

  Future<void> _signOut() async {
    final navigator = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _signingOut = true);
    try {
      // Close this page first so the sign-in screen is not hidden behind it.
      navigator.popUntil((route) => route.isFirst);
      await FirebaseAuth.instance.signOut();
    } catch (error) {
      messenger.showSnackBar(
        SnackBar(content: Text('Could not sign out: $error')),
      );
      if (mounted) setState(() => _signingOut = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final identity = widget.identity;
    final theme = Theme.of(context);
    final details = <(String, String)>[
      ('Email', identity.email),
      ('Employee ID', identity.employeeId),
      if (identity.companyName.isNotEmpty) ('Company', identity.companyName),
    ];
    return Scaffold(
      appBar: AppBar(
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        title: const Text(
          'Profile',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
        ),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(color: theme.dividerColor, height: 1),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 28, 20, 32),
        children: [
          Center(
            child: EmployeeAvatar(path: identity.profilePhotoPath, radius: 48),
          ),
          const SizedBox(height: 16),
          Text(
            identity.employeeName,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
          ),
          if (identity.jobTitle.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              identity.jobTitle,
              textAlign: TextAlign.center,
              style: TextStyle(color: theme.colorScheme.secondary),
            ),
          ],
          const SizedBox(height: 24),
          Card(
            child: Column(
              children: [
                for (var i = 0; i < details.length; i++) ...[
                  if (i > 0) const Divider(height: 1),
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 12,
                    ),
                    child: Row(
                      children: [
                        Text(
                          details[i].$1,
                          style: TextStyle(color: theme.colorScheme.secondary),
                        ),
                        const SizedBox(width: 16),
                        Expanded(
                          child: Text(
                            details[i].$2,
                            textAlign: TextAlign.end,
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 24),
          SizedBox(
            height: 48,
            child: OutlinedButton.icon(
              onPressed: _signingOut ? null : _signOut,
              icon: _signingOut
                  ? const SegmentedLoadingIndicator(segmentSize: 2)
                  : const Icon(LucideIcons.logOut, size: 18),
              label: const Text('Sign out'),
            ),
          ),
        ],
      ),
    );
  }
}
