# SPDX-License-Identifier: MIT
"""Optional interactive import of one Gmail INBOX UID. Requires IMAP access
and an app password. No discovery, persistent credentials or mailbox edits.
"""

import getpass
import imaplib
import re
import ssl
import sys
import warnings

if __package__:
    from .mail_docs import MAX_MAIL, print_docs, read_mail_bytes
else:
    from mail_docs import MAX_MAIL, print_docs, read_mail_bytes


class _Mailbox(imaplib.IMAP4_SSL):
    remaining = MAX_MAIL

    def read(self, size):
        # Bound incoming literals before imaplib allocates the payload.
        if not 0 < size <= self.remaining:
            raise ValueError("Invalid literal size")
        self.remaining -= size
        return super().read(size)

    def _log(self, line):
        # Even at debug level zero imaplib normally retains recent commands.
        pass

    def _mesg(self, *args, **kwargs):
        pass


def _attributes(response, uid):
    # Gmail can place UID on either side of a returned body literal.
    sequence, _, attrs = response.partition(b" ")
    if not sequence.isdigit() or not attrs.startswith(b"(") or not attrs.endswith(b")"):
        raise ValueError("Malformed response")
    tokens = attrs[1:-1].split()
    fields = dict(zip(tokens[::2], tokens[1::2]))
    if len(tokens) != 4 or fields.get(b"UID") != uid.encode("ascii"):
        raise ValueError("Unexpected UID")
    return fields


def _check_uid(uid):
    if not re.fullmatch(r"[1-9][0-9]{0,9}", uid) or int(uid) > 4294967295:
        raise ValueError("Expected one positive INBOX UID")


def _fetch(client, uid):
    _check_uid(uid)
    if client.select("INBOX", readonly=True)[0] != "OK":
        raise ValueError("Cannot examine INBOX")
    status, info = client.uid("FETCH", uid, "(UID RFC822.SIZE)")
    if status != "OK" or len(info) != 1:
        raise ValueError("No unique matching message")
    size = _attributes(info[0], uid).get(b"RFC822.SIZE", b"")
    if not size.isdigit() or not 0 < int(size) <= MAX_MAIL:
        raise ValueError("Invalid message size")
    status, parts = client.uid("FETCH", uid, "(UID BODY.PEEK[])")
    if status != "OK" or len(parts) != 2 or not isinstance(parts[0], tuple):
        raise ValueError("Missing message")
    (head, raw), tail = parts
    fields = _attributes(head + tail, uid)
    if fields.get(b"BODY[]") != b"{" + size + b"}" or len(raw) != int(size):
        raise ValueError("Message size mismatch")
    return raw


def _download(uid):
    _check_uid(uid)
    if not sys.stdin.isatty() or not sys.stderr.isatty():
        raise ValueError("Interactive terminal required")
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        account = getpass.getpass("Gmail address (hidden): ")
        password = getpass.getpass("Gmail app password (hidden): ").replace(" ", "")
    if (not re.fullmatch(r"[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+", account)
            or not re.fullmatch(r"[!-~]+", password)):
        raise ValueError("Invalid login input")
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    context.load_default_certs()
    with _Mailbox("imap.gmail.com", 993, ssl_context=context, timeout=25) as client:
        status, _ = client.login(account, password)
        del account, password
        if status != "OK":
            raise ValueError("Login failed")
        return _fetch(client, uid)


def main(args):
    if len(args) != 1:
        print("Usage: python gmail_one.py INBOX_UID", file=sys.stderr)
        return 2
    try:
        print_docs(read_mail_bytes(_download(args[0])))
    except (Exception, KeyboardInterrupt):
        print("Gmail import failed. Check UID, terminal, IMAP access and attachments.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
