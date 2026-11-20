import 'package:material_ui/material_ui.dart';

class SegmentedLoadingIndicator extends StatefulWidget {
  const SegmentedLoadingIndicator({super.key, this.segmentSize = 6});

  final double segmentSize;

  @override
  State<SegmentedLoadingIndicator> createState() =>
      _SegmentedLoadingIndicatorState();
}

class _SegmentedLoadingIndicatorState extends State<SegmentedLoadingIndicator>
    with SingleTickerProviderStateMixin {
  static const _segmentCount = 10;
  static const _activeColor = Color(0xFF8B5CF6);
  static const _cycleDuration = Duration(milliseconds: 1320);

  late final AnimationController _controller;
  int _activeSegments = 0;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(vsync: this, duration: _cycleDuration)
      ..addListener(_updateProgress)
      ..repeat();
  }

  void _updateProgress() {
    final activeSegments = (_controller.value * (_segmentCount + 1))
        .floor()
        .clamp(0, _segmentCount)
        .toInt();
    if (activeSegments == _activeSegments) return;
    setState(() => _activeSegments = activeSegments);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final inactiveColor = Theme.of(context).colorScheme.outline;
    final spacing = widget.segmentSize / 2;

    return Semantics(
      label: 'Loading',
      child: ExcludeSemantics(
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var index = 0; index < _segmentCount; index++)
              Padding(
                padding: EdgeInsets.only(
                  right: index == _segmentCount - 1 ? 0 : spacing,
                ),
                child: AnimatedContainer(
                  key: ValueKey(index),
                  width: widget.segmentSize,
                  height: widget.segmentSize,
                  duration: const Duration(milliseconds: 90),
                  color: index < _activeSegments ? _activeColor : inactiveColor,
                ),
              ),
          ],
        ),
      ),
    );
  }
}
