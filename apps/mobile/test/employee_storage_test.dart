import 'package:arcurate_mobile/employee_storage.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('accepts supported leave attachments within the upload limit', () {
    expect(validateLeaveAttachment('medical-note.pdf', 1024), isNull);
    expect(
      validateLeaveAttachment('photo.JPEG', maxLeaveAttachmentBytes),
      isNull,
    );
    expect(leaveAttachmentContentType('scan.png'), 'image/png');
  });

  test('rejects unsupported, empty, oversized, and overlong attachments', () {
    expect(validateLeaveAttachment('script.exe', 100), isNotNull);
    expect(validateLeaveAttachment('empty.pdf', 0), isNotNull);
    expect(
      validateLeaveAttachment('large.pdf', maxLeaveAttachmentBytes + 1),
      isNotNull,
    );
    expect(
      validateLeaveAttachment('${List.filled(252, 'a').join()}.pdf', 100),
      isNotNull,
    );
  });

  test('parses only valid attachment metadata', () {
    final attachment = LeaveAttachment.fromMap({
      'name': 'medical-note.pdf',
      'contentType': 'application/pdf',
      'sizeBytes': 1024,
    });

    expect(attachment.toMap(), {
      'name': 'medical-note.pdf',
      'contentType': 'application/pdf',
      'sizeBytes': 1024,
    });
    expect(
      () => LeaveAttachment.fromMap({
        'name': 'large.pdf',
        'contentType': 'application/pdf',
        'sizeBytes': maxLeaveAttachmentBytes + 1,
      }),
      throwsFormatException,
    );
  });
}
