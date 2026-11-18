import 'dart:typed_data';

import 'package:firebase_storage/firebase_storage.dart';

const maxLeaveAttachmentBytes = 5 * 1024 * 1024;
const allowedLeaveAttachmentTypes = {
  'application/pdf',
  'image/jpeg',
  'image/png',
};

class LeaveAttachment {
  const LeaveAttachment({
    required this.name,
    required this.contentType,
    required this.sizeBytes,
  });

  factory LeaveAttachment.fromMap(Object? value) {
    if (value is! Map) {
      throw const FormatException('Invalid leave attachment metadata.');
    }
    final data = Map<String, dynamic>.from(value);
    final name = data['name'];
    final contentType = data['contentType'];
    final sizeBytes = data['sizeBytes'];
    if (data.keys.toSet().difference({
          'name',
          'contentType',
          'sizeBytes',
        }).isNotEmpty ||
        name is! String ||
        name.isEmpty ||
        name.length > 255 ||
        contentType is! String ||
        !allowedLeaveAttachmentTypes.contains(contentType) ||
        sizeBytes is! int ||
        sizeBytes < 1 ||
        sizeBytes > maxLeaveAttachmentBytes) {
      throw const FormatException('Invalid leave attachment metadata.');
    }
    return LeaveAttachment(
      name: name,
      contentType: contentType,
      sizeBytes: sizeBytes,
    );
  }

  final String name;
  final String contentType;
  final int sizeBytes;

  Map<String, Object> toMap() => {
    'name': name,
    'contentType': contentType,
    'sizeBytes': sizeBytes,
  };
}

String? leaveAttachmentContentType(String fileName) {
  final extension = fileName.split('.').last.toLowerCase();
  return switch (extension) {
    'pdf' => 'application/pdf',
    'jpg' || 'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    _ => null,
  };
}

String? validateLeaveAttachment(String fileName, int sizeBytes) {
  if (leaveAttachmentContentType(fileName) == null) {
    return 'Choose a PDF, JPEG, or PNG file.';
  }
  if (sizeBytes < 1 || sizeBytes > maxLeaveAttachmentBytes) {
    return 'The attachment must be between 1 byte and 5 MB.';
  }
  if (fileName.length > 255) {
    return 'The file name must be 255 characters or fewer.';
  }
  return null;
}

String employeeProfilePhotoPath(String tenantId, String employeeId) =>
    'tenants/$tenantId/employees/$employeeId/profile-photo';

String leaveAttachmentStoragePath(
  String tenantId,
  String employeeId,
  String requestId,
) =>
    'tenants/$tenantId/employees/$employeeId/leave-attachments/'
    '$requestId/attachment';

Future<void> uploadLeaveAttachment({
  required String path,
  required Uint8List bytes,
  required String contentType,
}) async {
  await FirebaseStorage.instance
      .ref(path)
      .putData(bytes, SettableMetadata(contentType: contentType));
}

Future<void> deleteLeaveAttachment(String path) =>
    FirebaseStorage.instance.ref(path).delete();

Future<Uint8List?> readStorageFile(String path) =>
    FirebaseStorage.instance.ref(path).getData(maxLeaveAttachmentBytes);
