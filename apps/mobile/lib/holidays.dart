import 'dart:convert';
import 'dart:io';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import 'attendance.dart';

class PublicHoliday {
  const PublicHoliday(this.date, this.name);
  final String date;
  final String name;
}

List<PublicHoliday> parsePublicHolidays(Object? value, int year) {
  if (value is! Map<String, dynamic> || value['holidays'] is! List) {
    throw const FormatException('Invalid holiday response.');
  }
  final result = <PublicHoliday>[];
  for (final item in value['holidays'] as List) {
    if (item is! Map<String, dynamic> ||
        item['date'] is! String ||
        item['name'] is! String) {
      throw const FormatException('Invalid holiday response.');
    }
    final date = item['date'] as String;
    final parsed = DateFormat('yyyy-MM-dd').parseStrict(date);
    if (parsed.year != year || (item['name'] as String).trim().isEmpty) {
      throw const FormatException('Invalid holiday response.');
    }
    result.add(PublicHoliday(date, item['name'] as String));
  }
  return result;
}

Future<List<PublicHoliday>> _loadHolidays(String country, int year) async {
  final origin = parseAttendanceOrigin(attendanceOrigin);
  if (origin == null) {
    throw StateError(
      'The web service origin is not configured for this app build.',
    );
  }
  final client = HttpClient();
  try {
    final years = [year, if (country != 'MU' || year < 2030) year + 1];
    final all = <PublicHoliday>[];
    for (final value in years) {
      final uri = origin.replace(
        path: '/api/holidays',
        queryParameters: {'country': country, 'year': '$value'},
      );
      final request = await client
          .getUrl(uri)
          .timeout(const Duration(seconds: 30));
      request.followRedirects = false;
      final response = await request.close().timeout(
        const Duration(seconds: 30),
      );
      final text = await utf8.decoder
          .bind(response)
          .join()
          .timeout(const Duration(seconds: 30));
      final body = jsonDecode(text);
      if (response.statusCode != 200) {
        throw StateError(
          body is Map && body['error'] is String
              ? body['error'] as String
              : 'Could not load holidays.',
        );
      }
      all.addAll(parsePublicHolidays(body, value));
    }
    return all;
  } finally {
    client.close(force: true);
  }
}

class PublicHolidayAgenda extends StatefulWidget {
  const PublicHolidayAgenda({super.key, required this.tenantId});
  final String tenantId;

  @override
  State<PublicHolidayAgenda> createState() => _PublicHolidayAgendaState();
}

class _PublicHolidayAgendaState extends State<PublicHolidayAgenda> {
  late final Stream<DocumentSnapshot<Map<String, dynamic>>> _settings;
  String? _cacheKey;
  Future<List<PublicHoliday>>? _future;

  @override
  void initState() {
    super.initState();
    _settings = FirebaseFirestore.instance
        .collection('tenants')
        .doc(widget.tenantId)
        .collection('settings')
        .doc('calendar')
        .snapshots();
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
      stream: _settings,
      builder: (context, settings) {
        if (settings.hasError) {
          return Text('Could not load calendar settings: ${settings.error}');
        }
        if (!settings.hasData) return const Text('Loading public holidays…');
        final country = settings.data!.data()?['countryCode'];
        if (country == null || country == '') {
          return const Text(
            'Your company has not selected a country for public holidays.',
          );
        }
        if (country is! String) {
          return const Text('The company country setting is invalid.');
        }
        final year = DateTime.now().year;
        final key = '$country:$year';
        if (_cacheKey != key) {
          _cacheKey = key;
          _future = _loadHolidays(country, year);
        }
        return FutureBuilder<List<PublicHoliday>>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              return Text('Could not load public holidays: ${snapshot.error}');
            }
            if (!snapshot.hasData) {
              return const Text('Loading public holidays…');
            }
            final today = DateFormat('yyyy-MM-dd').format(DateTime.now());
            final upcoming =
                snapshot.data!
                    .where((holiday) => holiday.date.compareTo(today) >= 0)
                    .toList()
                  ..sort((a, b) => a.date.compareTo(b.date));
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (upcoming.isEmpty)
                  const Text('No upcoming public holidays found.'),
                for (final holiday in upcoming.take(5))
                  ListTile(
                    title: Text(holiday.name),
                    subtitle: Text(holiday.date),
                  ),
                const SelectableText(
                  'Sources: https://date.nager.at; Mauritius: https://openworkdays.com (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/). Verify dates locally.',
                  style: TextStyle(fontSize: 11),
                ),
              ],
            );
          },
        );
      },
    );
  }
}
