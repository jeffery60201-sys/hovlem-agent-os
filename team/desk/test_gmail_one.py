# SPDX-License-Identifier: MIT
"""Offline protocol tests. No credentials, network access or mailbox required."""

import io
import ssl
import unittest
import warnings
from unittest.mock import MagicMock, call, patch

if __package__:
    from . import gmail_one as gmail
else:
    import gmail_one as gmail


_TRANSPORT = gmail._Mailbox


def mailbox():
    client = MagicMock()
    client.login.return_value = ("OK", [])
    client.select.return_value = ("OK", [])
    client.uid.side_effect = [
        ("OK", [b"1 (UID 7 RFC822.SIZE 4)"]),
        ("OK", [(b"1 (UID 7 BODY[] {4}", b"demo"), b")"]),
    ]
    return client


class GmailTests(unittest.TestCase):
    def setUp(self):
        self.client = mailbox()
        self.conn = self.enterContext(patch.object(gmail, "_Mailbox"))
        self.conn.return_value.__enter__.return_value = self.client
        self.prompt = self.enterContext(patch.object(gmail.getpass, "getpass"))
        self.prompt.side_effect = ["demo@example.invalid", "synthetic"]
        self.err = self.enterContext(patch.object(gmail.sys, "stderr", io.StringIO()))
        self.interactive = self.enterContext(patch.object(gmail.sys, "stdin"))
        self.interactive.isatty.return_value = True
        self.err.isatty = lambda: True

    def test_one_uid_with_tls_and_read_only_commands(self):
        with patch.object(gmail, "read_mail_bytes", return_value=[]) as parse, \
             patch.object(gmail, "print_docs") as output:
            self.assertEqual(gmail.main(["7"]), 0)
            parse.assert_called_once_with(b"demo")
            output.assert_called_once_with([])
        args, kwargs = self.conn.call_args
        self.assertEqual(args, ("imap.gmail.com", 993))
        self.assertTrue(kwargs["ssl_context"].check_hostname)
        self.assertEqual(kwargs["ssl_context"].verify_mode, ssl.CERT_REQUIRED)
        self.assertEqual(self.client.method_calls, [
            call.login("demo@example.invalid", "synthetic"),
            call.select("INBOX", readonly=True),
            call.uid("FETCH", "7", "(UID RFC822.SIZE)"),
            call.uid("FETCH", "7", "(UID BODY.PEEK[])"),
        ])
        self.conn.return_value.__exit__.assert_called_once()

    def test_invalid_uids_and_noninteractive_input_never_prompt(self):
        for uid in ("*", "0", "1:5", "7,8", "4294967296", "7\n", "-3", "١"):
            self.assertEqual(gmail.main([uid]), 2)
        self.interactive.isatty.return_value = False
        self.assertEqual(gmail.main(["7"]), 2)
        self.prompt.assert_not_called()
        self.conn.assert_not_called()

    def test_rejects_getpass_echo_fallback(self):
        self.prompt.side_effect = lambda _: warnings.warn("echo", gmail.getpass.GetPassWarning)
        self.assertEqual(gmail.main(["7"]), 2)
        self.conn.assert_not_called()

    def test_invalid_size_or_uid_stops_before_body(self):
        for info in ([b"1 (UID 7 RFC822.SIZE 999999999)"], [b"1 (UID 8 RFC822.SIZE 4)"], []):
            client = mailbox()
            client.uid.side_effect = [("OK", info)]
            with self.assertRaises(ValueError):
                gmail._fetch(client, "7")
            self.assertEqual(client.uid.call_count, 1)

    def test_rejects_truncation_or_wrong_body(self):
        for body in (b"short", b"demo"):
            client = mailbox()
            client.uid.side_effect = [
                ("OK", [b"1 (RFC822.SIZE 4 UID 7)"]),
                ("OK", [(b"1 (BODY[] {4}", body), b" UID 8)" if body == b"demo" else b" UID 7)"]),
            ]
            with self.assertRaises(ValueError):
                gmail._fetch(client, "7")

    def test_transport_bounds_literal_before_read(self):
        transport = object.__new__(_TRANSPORT)
        with patch.object(gmail.imaplib.IMAP4_SSL, "read") as read, self.assertRaises(ValueError):
            transport.read(gmail.MAX_MAIL + 1)
        read.assert_not_called()

    def test_server_errors_are_redacted(self):
        self.client.login.side_effect = ValueError("sensitive server reply")
        with patch.object(gmail, "print_docs") as output:
            self.assertEqual(gmail.main(["7"]), 2)
            output.assert_not_called()
        self.assertNotIn("sensitive", self.err.getvalue())
        self.client.select.assert_not_called()


if __name__ == "__main__":
    unittest.main()
