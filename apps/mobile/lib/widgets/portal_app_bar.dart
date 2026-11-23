import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import 'employee_avatar.dart';

class PortalAppBar extends StatelessWidget implements PreferredSizeWidget {
  const PortalAppBar({
    super.key,
    required this.notification,
    required this.onToggleTheme,
    required this.onOpenProfile,
    this.profilePhotoPath,
  });

  final Widget notification;
  final String? profilePhotoPath;
  final VoidCallback onToggleTheme;
  final VoidCallback onOpenProfile;

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight + 1);

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AppBar(
      elevation: 0,
      scrolledUnderElevation: 0,
      surfaceTintColor: Colors.transparent,
      titleSpacing: 16,
      title: const _BrandLogo(),
      actions: [
        notification,
        IconButton(
          tooltip: 'Toggle theme',
          onPressed: onToggleTheme,
          icon: Icon(
            theme.brightness == Brightness.light
                ? LucideIcons.moon
                : LucideIcons.sun,
          ),
        ),
        IconButton(
          tooltip: 'Profile',
          onPressed: onOpenProfile,
          icon: EmployeeAvatar(path: profilePhotoPath, radius: 14),
        ),
        const SizedBox(width: 4),
      ],
      bottom: PreferredSize(
        preferredSize: const Size.fromHeight(1),
        child: Container(color: theme.dividerColor, height: 1),
      ),
    );
  }
}

class _BrandLogo extends StatelessWidget {
  const _BrandLogo();

  @override
  Widget build(BuildContext context) {
    return const Align(
      alignment: Alignment.centerLeft,
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(IconsaxPlusBold.hierarchy_square_3, size: 26),
            SizedBox(width: 8),
            Text(
              'arcurate',
              style: TextStyle(
                fontSize: 24,
                fontWeight: FontWeight.w800,
                height: 1,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
