# SPDX-License-Identifier: MIT
"""Read explicit document attachments from one local .eml for manual review."""

import json
import sys
from email import policy
from email.message import EmailMessage
from email.parser import BytesParser
from pathlib import Path
from tempfile import TemporaryDirectory

if __package__:
    from .read_docs import read_docs
else:
    from read_docs import read_docs


MAX_MAIL = 12 * 1024 * 1024
MAX_FILE = 2 * 1024 * 1024
MAX_FILES = 32
MIME_TYPES = {
    ".pdf": {"application/pdf"},
    ".xlsx": {"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},
    ".csv": {"text/csv", "application/csv", "text/plain"},
    ".txt": {"text/plain"},
}


def _attachments(raw):
    remaining = 128

    def new_part(*, policy):
        nonlocal remaining
        remaining -= 1
        if remaining < 0:
            raise ValueError("Too many MIME parts")
        return EmailMessage(policy=policy)

    parser = BytesParser(policy=policy.strict.clone(message_factory=new_part))
    mail = parser.parsebytes(raw)
    if mail.get_content_type() != "multipart/mixed" or mail.get_content_disposition():
        raise ValueError("Expected a multipart message")
    direct = set(mail.iter_parts())
    for part in mail.walk():
        for header in ("Content-Type", "Content-Disposition", "Content-Transfer-Encoding"):
            values = part.get_all(header, [])
            if len(values) > 1 or any(value.defects for value in values):
                raise ValueError("Invalid MIME header")
        if part.get_content_maintype() == "message":
            raise ValueError("Nested mail is unsupported")
        if part.get_content_disposition() != "attachment":
            continue
        if part not in direct or part.is_multipart():
            raise ValueError("Nested attachment")
        name = part.get_param("filename", header="Content-Disposition")
        if not name or any(c in "/\\:" or ord(c) < 32 for c in name):
            raise ValueError("Invalid attachment name")
        # Only a constant suffix crosses the boundary into the filesystem.
        suffix = next((s for s in MIME_TYPES if name.lower().endswith(s)), None)
        if not suffix or part.get_content_type() not in MIME_TYPES[suffix] | {"application/octet-stream"}:
            raise ValueError("Unsupported attachment type")
        encoding = part.get("Content-Transfer-Encoding", "7bit").lower()
        if encoding not in {"base64", "quoted-printable", "7bit", "8bit", "binary"}:
            raise ValueError("Unknown attachment encoding")
        data = part.get_payload(decode=True)
        if not data or len(data) > MAX_FILE:
            raise ValueError("Invalid attachment size")
        yield suffix, data


def read_mail_bytes(raw):
    """Validate a single bounded message and parse all documents atomically."""
    if not raw or len(raw) > MAX_MAIL:
        raise ValueError("Invalid message size")
    with TemporaryDirectory() as folder:
        paths = []
        for index, (suffix, data) in enumerate(_attachments(raw)):
            if index >= MAX_FILES:
                raise ValueError("Too many attachments")
            path = Path(folder) / f"document-{index}{suffix}"
            path.write_bytes(data)
            paths.append(path)
        if not paths:
            raise ValueError("No document attachments")
        return read_docs(paths)


def read_mail(path):
    path = Path(path)
    if path.suffix.lower() != ".eml" or not path.is_file():
        raise ValueError("Expected a local .eml file")
    with path.open("rb") as stream:
        return read_mail_bytes(stream.read(MAX_MAIL + 1))


def print_docs(docs):
    text = json.dumps(docs, ensure_ascii=False, allow_nan=False)
    sys.stdout.buffer.write((text + "\n").encode("utf-8"))


def main(args):
    if len(args) != 1:
        print("Usage: python mail_docs.py FILE.eml", file=sys.stderr)
        return 2
    try:
        print_docs(read_mail(args[0]))
    except Exception:
        # Never include raw MIME, attachment names or parser diagnostics.
        print("Unable to import document attachments.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
