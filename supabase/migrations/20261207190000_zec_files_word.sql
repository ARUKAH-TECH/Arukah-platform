-- Teachers and the administrator may upload Word files (.docx, .doc) as well as PDF.
update storage.buckets
set allowed_mime_types = array['application/pdf','image/png','image/jpeg','image/webp','application/json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword']
where id = 'zec-files';
