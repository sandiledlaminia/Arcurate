import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

class PortalAppBar extends StatelessWidget implements PreferredSizeWidget {
  const PortalAppBar({
    super.key,
    required this.title,
    required this.companyName,
    required this.notification,
    required this.onToggleTheme,
    required this.onLogout,
    this.avatar,
  });

  final String title;
  final String companyName;
  final Widget notification;
  final Widget? avatar;
  final VoidCallback onToggleTheme;
  final VoidCallback onLogout;

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight + 1);

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    return AppBar(
      elevation: 0,
      scrolledUnderElevation: 0,
      surfaceTintColor: Colors.transparent,
      title: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          if (companyName.isNotEmpty)
            Text(
              companyName,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: scheme.secondary,
                fontSize: 12,
                fontWeight: FontWeight.normal,
              ),
            ),
        ],
      ),
      actions: [
        IconButtonTheme(
          data: IconButtonThemeData(
            style: IconButton.styleFrom(
              minimumSize: const Size(32, 32),
              fixedSize: const Size(32, 32),
              padding: EdgeInsets.zero,
              tapTargetSize: MaterialTapTargetSize.padded,
              iconSize: 16,
              foregroundColor: scheme.secondary,
              backgroundColor: scheme.surface,
              shape: RoundedRectangleBorder(
                side: BorderSide(color: scheme.outline),
              ),
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              notification,
              ?avatar,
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
                tooltip: 'Log out',
                onPressed: onLogout,
                icon: const Icon(LucideIcons.logOut),
              ),
              const SizedBox(width: 8),
            ],
          ),
        ),
      ],
      bottom: PreferredSize(
        preferredSize: const Size.fromHeight(1),
        child: Container(color: theme.dividerColor, height: 1),
      ),
    );
  }
}
