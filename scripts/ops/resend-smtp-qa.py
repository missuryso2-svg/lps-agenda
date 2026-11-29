"""QA-only Resend STARTTLS and allowlisted delivery of local Auth messages."""
import argparse
import email
import email.policy
import json
import os
import re
import smtplib
import ssl
from email.utils import getaddresses
from urllib.request import urlopen

SENDER = "contato@mail.lpsagenda.com.br"
MAILPIT = "http://127.0.0.1:59904/api/v1/message/"
SUBJECTS = {"Confirme sua conta no LPS Agenda", "Redefina sua senha do LPS Agenda"}


def messages(ids, recipient):
    items = []
    for message_id in ids:
        if not re.fullmatch(r"[a-zA-Z0-9_-]{8,80}", message_id):
            raise ValueError("Invalid local Mailpit ID")
        with urlopen(MAILPIT + message_id + "/raw", timeout=8) as response:
            content = response.read(262_145)
        if len(content) > 262_144:
            raise ValueError("Message above QA size cap")
        message = email.message_from_bytes(content, policy=email.policy.SMTP)
        destinations = getaddresses(message.get_all("To", []))
        if [address.lower() for _, address in destinations] != [recipient]:
            raise ValueError("Recipient not allowlisted")
        if any(message.get_all(field) for field in ("Cc", "Bcc", "Resent-To", "Resent-Cc", "Resent-Bcc")):
            raise ValueError("Additional recipient header")
        if message.get("Subject") not in SUBJECTS:
            raise ValueError("Unexpected Auth message")
        if message.get("From"):
            del message["From"]
        message["From"] = f"LPS Agenda <{SENDER}>"
        items.append(message)
    if len({item["Subject"] for item in items}) != len(items):
        raise ValueError("Repeated kind of test message")
    return items


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mailpit-id", action="append", default=[])
    args = parser.parse_args()
    recipient = os.environ.get("LPS_SMTP_QA_RECIPIENT", "").strip().lower()
    credential = os.environ.get("LPS_QA_RESEND_SMTP_KEY", "")
    if args.mailpit_id:
        if (len(args.mailpit_id) > 2 or not credential or
                not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", recipient)):
            raise ValueError("Missing QA delivery inputs")
        outgoing = messages(args.mailpit_id, recipient)
    else:
        outgoing = []
    context = ssl.create_default_context()
    with smtplib.SMTP("smtp.resend.com", 587, timeout=12) as smtp:
        code, _ = smtp.ehlo()
        if code != 250 or not smtp.has_extn("starttls"):
            raise RuntimeError("STARTTLS unavailable")
        smtp.starttls(context=context)
        code, _ = smtp.ehlo()
        if code != 250:
            raise RuntimeError("TLS SMTP negotiation failed")
        print(json.dumps({"transport": "STARTTLS", "tls": smtp.sock.version(),
                          "certificate_verified": True, "port": 587}))
        if outgoing:
            smtp.login("resend", credential)
            for message in outgoing:
                if smtp.send_message(message, from_addr=SENDER, to_addrs=[recipient]):
                    raise RuntimeError("SMTP recipient rejected")
                print(json.dumps({"provider_accepted": str(message["Subject"])}))


if __name__ == "__main__":
    try:
        run()
    except (OSError, ValueError, RuntimeError, smtplib.SMTPException) as error:
        print(json.dumps({"smtp_status": "failed", "type": type(error).__name__}))
        raise SystemExit(1)
