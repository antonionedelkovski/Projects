/**
 * Synthetic test file generators.
 *
 * Produces minimal valid-looking files on disk for upload-type tests.
 * Tests that use these files should tolerate either success (200) or graceful
 * server-side rejection (4xx with error UI), since the content is intentionally
 * minimal rather than fully-valid for every consumer.
 */
import fs from 'fs';
import path from 'path';

/** Minimal ZIP archive containing a single _rels/.rels entry — used as the
 *  stand-in body for OOXML (docx/xlsx/pptx) uploads. Mirrors the approach
 *  already used in dq-upload.spec.ts so behaviour stays consistent. */
const MINIMAL_OOXML_ZIP_BASE64 =
  'UEsDBBQAAAAIAAAAAACKIYowAAAAACgAAAALABwAX3JlbHMvLnJlbHNVVAkAA' +
  'wAAAAAAAAB1xrEKwjAQgOFdyB2O29VBRKR0EXQVewdz9moTLpfwjn7+gwi6O' +
  'P7f8FfNa/TqDZl9YoNbXYKCcMk9h4eBe3d72oMqgsKPPjEYuHIB1d4eFi+cU' +
  'cqNR8kGxlICADIvuAioy++z7O6Hw8lsdo8LP1BLAQIeAxQAAAAIAAAAAAC' +
  'KIYowAAAAACgAAAALABgAAAAAAAABAAAApIEAAAAAX3JlbHMvLnJlbHNVVAU' +
  'AAwAAAAB1eAsAAQT2AQAABBQAAABQSwUGAAAAAAEAAQBRAAAAZQAAAAAA';

/** 1x1 transparent PNG (well-known byte sequence). */
const PNG_1X1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

/** 1x1 white JPEG (minimal valid JFIF). */
const JPG_1X1_BASE64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5/ooooA//2Q==';

/** Minimal legacy .doc (OLE2 Compound Document) header — server will either
 *  accept or reject with a friendly error; tests treat both as valid. */
const DOC_OLE2_BASE64 = '0M8R4KGxGuEAAAAAAAAAAAAAAAAAAAAAPgADAP7/CQAGAAAAAAAAAAAAAAABAAAAAQAAAA==';

/** Generate every synthetic file type into the given directory.
 *  Returns a map of file-type key -> absolute path. */
export function generateAllTestFiles(targetDir: string): Record<string, string> {
  fs.mkdirSync(targetDir, { recursive: true });

  const p = (name: string) => path.join(targetDir, name);
  const writeBase64 = (name: string, b64: string): string => {
    const abs = p(name);
    fs.writeFileSync(abs, Buffer.from(b64, 'base64'));
    return abs;
  };
  const writeText = (name: string, body: string): string => {
    const abs = p(name);
    fs.writeFileSync(abs, body, 'utf-8');
    return abs;
  };

  return {
    docx: writeBase64('test-document.docx', MINIMAL_OOXML_ZIP_BASE64),
    xlsx: writeBase64('test-spreadsheet.xlsx', MINIMAL_OOXML_ZIP_BASE64),
    pptx: writeBase64('test-presentation.pptx', MINIMAL_OOXML_ZIP_BASE64),
    doc: writeBase64('test-legacy.doc', DOC_OLE2_BASE64),
    png: writeBase64('test-image.png', PNG_1X1_BASE64),
    jpg: writeBase64('test-photo.jpg', JPG_1X1_BASE64),
    txt: writeText('test-notes.txt', 'E2E sample text content.\nLine two.\n'),
    csv: writeText('test-data.csv', 'id,name,status\n1,Alpha,active\n2,Beta,inactive\n'),
    rtf: writeText(
      'test-rich.rtf',
      '{\\rtf1\\ansi\\deff0 {\\fonttbl {\\f0 Times New Roman;}} E2E RTF sample.\\par}',
    ),
  };
}
