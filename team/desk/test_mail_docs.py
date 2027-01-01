# SPDX-License-Identifier: MIT
"""Synthetic MIME examples only. No mail account or external fixtures."""

import io
import json
import unittest
from email.errors import MessageError
from email.message import EmailMessage
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

if __package__:
    from . import mail_docs as mail
else:
    import mail_docs as mail


PO = dict(type="PO", id="PO-201", po="PO-201", sku="LT-12", revision="B",
          quantity=1200, unitCents=875, currency="USD", terms="FOB Yantian")
PL = dict(type="PL", id="PL-A-201", po="PO-201", sku="LT-12", revision="B",
          quantity=688, batch="A")


def message():
    msg = EmailMessage()
    msg.set_content("Body must never appear in output")
    msg.add_attachment("\n".join(f"{k}: {v}" for k, v in PO.items()), filename="order.TXT")
    return msg


class MailTests(unittest.TestCase):
    def test_cli_returns_only_attached_documents(self):
        msg = message()
        msg.add_attachment("unrelated", filename="inline.txt", disposition="inline")
        csv = "Field,Value\n" + "\n".join(f"{k},{v}" for k, v in PL.items())
        msg.add_attachment(csv, subtype="csv", filename="packing.csv")
        with TemporaryDirectory() as folder, patch.object(mail.sys, "stdout") as out:
            path = Path(folder) / "demo.eml"
            path.write_bytes(msg.as_bytes())
            out.buffer = io.BytesIO()
            self.assertEqual(mail.main([str(path)]), 0)
            self.assertEqual(json.loads(out.buffer.getvalue()), [PO, PL])

    def test_uses_generated_paths_then_cleans_up(self):
        msg = message()
        for ext in ("xlsx", "pdf"):
            msg.add_attachment(b"demo", maintype="application", subtype="octet-stream",
                               filename="external." + ext)
        with patch.object(mail, "read_docs", return_value=[PO]) as parse:
            self.assertEqual(mail.read_mail_bytes(msg.as_bytes()), [PO])
            paths, = parse.call_args.args
            self.assertEqual([p.name for p in paths],
                             ["document-0.txt", "document-1.xlsx", "document-2.pdf"])
            self.assertFalse(paths[0].parent.exists())

    def test_rejects_missing_inline_and_nested_attachments(self):
        inline = EmailMessage()
        inline.set_content("demo")
        inline.add_attachment("ignored", filename="demo.txt", disposition="inline")
        nested = message()
        nested.add_attachment(message())
        embedded = message()
        embedded.attach(message())
        for msg in (EmailMessage(), inline, nested, embedded):
            with self.assertRaises(ValueError):
                mail.read_mail_bytes(msg.as_bytes())

    def test_rejects_unknown_unsafe_and_missing_names(self):
        for name in ("duplicate.exe", "../outside.txt", "a\\b.txt", "a:doc.txt", None):
            msg = message()
            msg.add_attachment("extra", filename=name)
            with patch.object(mail, "read_docs") as parse, self.assertRaises(ValueError):
                mail.read_mail_bytes(msg.as_bytes())
            parse.assert_not_called()

    def test_duplicate_documents_fail_as_one_batch(self):
        msg = message()
        msg.attach(list(message().iter_attachments())[0])
        with self.assertRaises(ValueError):
            mail.read_mail_bytes(msg.as_bytes())

    def test_limits_and_malformed_input(self):
        raw = message().as_bytes()
        for key in ("MAX_MAIL", "MAX_FILE", "MAX_FILES"):
            with patch.object(mail, key, 0), self.assertRaises(ValueError):
                mail.read_mail_bytes(raw)
        msg = message()
        part = next(msg.iter_attachments())
        part.replace_header("Content-Transfer-Encoding", "base64")
        part.set_payload("%%%")
        for broken in (raw[:-10], msg.as_bytes()):
            with self.assertRaises((MessageError, ValueError)):
                mail.read_mail_bytes(broken)

    def test_error_output_is_generic(self):
        with patch.object(mail, "read_mail", side_effect=ValueError("sensitive")), \
             patch.object(mail.sys, "stderr", new_callable=io.StringIO) as err, \
             patch.object(mail.sys, "stdout") as out:
            self.assertEqual(mail.main(["fake.eml"]), 2)
            self.assertEqual(err.getvalue(), "Unable to import document attachments.\n")
            out.buffer.write.assert_not_called()


if __name__ == "__main__":
    unittest.main()
