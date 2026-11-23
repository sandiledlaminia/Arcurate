import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

Offset particleRepulsion(Offset particle, Offset? pointer) {
  if (pointer == null) return Offset.zero;
  final difference = particle - pointer;
  final distance = difference.distance;
  if (distance == 0 || distance >= 190) return Offset.zero;
  final influence = 1 - distance / 190;
  return difference / distance * (influence * influence * 48);
}

class ParticleBackground extends StatefulWidget {
  const ParticleBackground({super.key, required this.child});

  final Widget child;

  @override
  State<ParticleBackground> createState() => _ParticleBackgroundState();
}

class _ParticleBackgroundState extends State<ParticleBackground>
    with SingleTickerProviderStateMixin {
  late final AnimationController _animation;
  final _pointer = ValueNotifier<Offset?>(null);
  final _field = _ParticleField();
  bool _reduceMotion = false;

  @override
  void initState() {
    super.initState();
    _animation = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 20),
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _reduceMotion = MediaQuery.disableAnimationsOf(context);
    if (_reduceMotion) {
      _animation.stop();
      _pointer.value = null;
      _field.resetMotion();
    } else if (!_animation.isAnimating) {
      _animation.repeat();
    }
  }

  @override
  void dispose() {
    _animation.dispose();
    _pointer.dispose();
    super.dispose();
  }

  void _move(Offset position) {
    if (!_reduceMotion) _pointer.value = position;
  }

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return MouseRegion(
      onHover: (event) => _move(event.localPosition),
      onExit: (_) => _pointer.value = null,
      child: Listener(
        onPointerDown: (event) => _move(event.localPosition),
        onPointerMove: (event) => _move(event.localPosition),
        onPointerUp: (_) => _pointer.value = null,
        onPointerCancel: (_) => _pointer.value = null,
        child: Stack(
          fit: StackFit.expand,
          children: [
            RepaintBoundary(
              child: CustomPaint(
                painter: _ParticlePainter(
                  field: _field,
                  animation: _animation,
                  pointer: _pointer,
                  reduceMotion: _reduceMotion,
                  color: dark
                      ? const Color(0xFFBEC7D7)
                      : const Color(0xFF40404C),
                ),
              ),
            ),
            widget.child,
          ],
        ),
      ),
    );
  }
}

class _Particle {
  _Particle(this.origin, this.phase, this.speed);
  final Offset origin;
  final double phase;
  final int speed;
  Offset displacement = Offset.zero;
}

class _ParticleField {
  Size? size;
  final particles = <_Particle>[];
  final edges = <(int, int)>[];
  double? previousTime;

  void resetMotion() {
    previousTime = null;
    for (final particle in particles) {
      particle.displacement = Offset.zero;
    }
  }

  void layout(Size newSize) {
    if (size == newSize) return;
    size = newSize;
    resetMotion();
    particles.clear();
    edges.clear();
    final columns = math.max(2, (newSize.width / 105).ceil());
    final rows = math.max(2, (newSize.height / 105).ceil());
    final random = math.Random(42);
    for (var row = 0; row <= rows; row++) {
      for (var column = 0; column <= columns; column++) {
        particles.add(
          _Particle(
            Offset(
              column / columns * newSize.width +
                  (random.nextDouble() - .5) * 55,
              row / rows * newSize.height + (random.nextDouble() - .5) * 55,
            ),
            random.nextDouble() * math.pi * 2,
            random.nextInt(3) + 1,
          ),
        );
      }
    }
    final connections = <(int, int)>{};
    for (var index = 0; index < particles.length; index++) {
      final row = index ~/ (columns + 1);
      final column = index % (columns + 1);
      final neighbors = <(int, double)>[];
      for (var y = math.max(0, row - 2); y <= math.min(rows, row + 2); y++) {
        for (
          var x = math.max(0, column - 2);
          x <= math.min(columns, column + 2);
          x++
        ) {
          final other = y * (columns + 1) + x;
          if (other == index) continue;
          neighbors.add((
            other,
            (particles[index].origin - particles[other].origin).distanceSquared,
          ));
        }
      }
      neighbors.sort((a, b) => a.$2.compareTo(b.$2));
      for (final neighbor in neighbors.take(3)) {
        connections.add((
          math.min(index, neighbor.$1),
          math.max(index, neighbor.$1),
        ));
      }
    }
    edges.addAll(connections);
  }
}

class _ParticlePainter extends CustomPainter {
  _ParticlePainter({
    required this.field,
    required this.animation,
    required this.pointer,
    required this.reduceMotion,
    required this.color,
  }) : super(repaint: Listenable.merge([animation, pointer]));

  final _ParticleField field;
  final Animation<double> animation;
  final ValueNotifier<Offset?> pointer;
  final bool reduceMotion;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    field.layout(size);
    final time = reduceMotion ? 0.0 : animation.value;
    var delta = field.previousTime == null
        ? 1 / 60
        : (time - field.previousTime!) * 20;
    if (delta < 0) delta += 20;
    delta = delta.clamp(0, .05);
    field.previousTime = time;
    final easing = reduceMotion ? 0.0 : 1 - math.exp(-delta * 9);
    final positions = <Offset>[];
    final glow = <double>[];
    for (final particle in field.particles) {
      final angle = time * math.pi * 2 * particle.speed + particle.phase;
      final base =
          particle.origin + Offset(math.sin(angle) * 9, math.cos(angle) * 9);
      final target = particleRepulsion(
        base,
        reduceMotion ? null : pointer.value,
      );
      particle.displacement += (target - particle.displacement) * easing;
      positions.add(base + particle.displacement);
      final distance = pointer.value == null
          ? double.infinity
          : (base - pointer.value!).distance;
      glow.add(reduceMotion ? 0 : math.max(0, 1 - distance / 230));
    }
    final paint = Paint()..strokeWidth = .7;
    for (final (start, end) in field.edges) {
      paint.color = color.withValues(
        alpha: .08 + math.max(glow[start], glow[end]) * .42,
      );
      canvas.drawLine(positions[start], positions[end], paint);
    }
    for (var index = 0; index < positions.length; index++) {
      paint.color = color.withValues(alpha: .24 + glow[index] * .65);
      canvas.drawCircle(positions[index], 1.4 + glow[index] * 1.5, paint);
    }
  }

  @override
  bool shouldRepaint(covariant _ParticlePainter oldDelegate) =>
      color != oldDelegate.color || reduceMotion != oldDelegate.reduceMotion;
}
